# backend/services/auto_upload.py

import re
import os
import io
import pickle
import hashlib
import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestRegressor


# ---------------------------------------------------------------------
# Fuzzy matching for schema detection
# ---------------------------------------------------------------------
def fuzzy_match(col):
    c = col.lower()
    if any(k in c for k in ['sale', 'sales', 'revenue', 'amount', 'demand']):
        return 'sales'
    if any(k in c for k in ['inventory', 'stock', 'qty', 'quantity', 'onhand']):
        return 'inventory'
    if any(k in c for k in ['date', 'time', 'day', 'timestamp']):
        return 'date'
    return "unknown"


# ---------------------------------------------------------------------
# PROCESS + STORE CSV (NOW WITH SAFE COLUMN SHORTENING + LOGGING)
# ---------------------------------------------------------------------
def process_and_store_csv(cnx, name, df):
    cursor = cnx.cursor(buffered=True)

    table_name = f"uploaded_{int(pd.Timestamp.now().timestamp())}"

    MAX_COL_LEN = 50  # MySQL max is 64; keep margin
    renamed_columns = []  # <-- list for logging to frontend

    cols = []
    for original_col in df.columns:
        name_col = str(original_col).strip()

        if name_col == "" or name_col.lower() == "none":
            name_col = f"col_{len(cols)}"

        # Clean illegal characters
        cleaned = re.sub(r"[^0-9a-zA-Z_]", "_", name_col).lower()

        # Shorten extremely long names
        was_shortened = False
        if len(cleaned) > MAX_COL_LEN:
            was_shortened = True
            readable_part = cleaned[:30]
            h = hashlib.md5(cleaned.encode()).hexdigest()[:8]
            cleaned = f"{readable_part}_{h}"

        # Ensure uniqueness
        base = cleaned
        counter = 2
        while cleaned in cols:
            cleaned = f"{base}_{counter}"
            counter += 1

        cols.append(cleaned)

        if was_shortened:
            renamed_columns.append({
                "original": original_col,
                "final": cleaned,
                "reason": "too long"
            })
        elif cleaned != original_col:
            renamed_columns.append({
                "original": original_col,
                "final": cleaned,
                "reason": "normalized"
            })

    df.columns = cols

    # Build SQL CREATE TABLE
    col_defs = []
    for c in cols:
        if pd.api.types.is_numeric_dtype(df[c]):
            col_defs.append(f"`{c}` DOUBLE")
        else:
            col_defs.append(f"`{c}` TEXT")

    cursor.execute(
        f"CREATE TABLE `{table_name}` (id INT AUTO_INCREMENT PRIMARY KEY, {', '.join(col_defs)})"
    )

    # Prepare INSERT SQL
    insert_sql = (
        f"INSERT INTO `{table_name}` ({', '.join([f'`{c}`' for c in cols])}) "
        f"VALUES ({','.join(['%s'] * len(cols))})"
    )

    # Prepare rows for executemany()
    rows_to_insert = []
    for _, row in df.iterrows():
        values = []
        for x in row.tolist():
            if pd.isna(x):
                values.append(None)
            else:
                try: 
                    values.append(float(x))
                except:
                    values.append(str(x))
        rows_to_insert.append(tuple(values))

    # Insert in chunks for large files
    chunk_size = 5000
    for i in range(0, len(rows_to_insert), chunk_size):
        cursor.executemany(insert_sql, rows_to_insert[i:i + chunk_size])

    # Save dataset record
    cursor.execute(
        "INSERT INTO uploaded_datasets (name, table_name) VALUES (%s,%s)",
        (name, table_name),
    )
    dataset_id = cursor.lastrowid

    # Save schema roles
    for c in cols:
        role = fuzzy_match(c)
        cursor.execute(
            "INSERT INTO uploaded_schema (dataset_id, column_name, detected_role) VALUES (%s,%s,%s)",
            (dataset_id, c, role),
        )

    cnx.commit()
    cursor.close()

    return dataset_id, {
        "table": table_name,
        "columns": cols,
        "renamed_columns": renamed_columns  # <<--- send to frontend
    }


# ---------------------------------------------------------------------
# TRAIN MODEL AFTER UPLOAD
# ---------------------------------------------------------------------
def detect_columns_and_train(cnx, dataset_id):
    cursor = cnx.cursor(buffered=True)

    cursor.execute("SELECT table_name FROM uploaded_datasets WHERE id=%s", (dataset_id,))
    row = cursor.fetchone()
    if not row:
        cursor.close()
        return {"status": "missing_table"}
    
    t = row[0]

    cursor.execute(
        "SELECT column_name, detected_role FROM uploaded_schema WHERE dataset_id=%s",
        (dataset_id,)
    )
    schema = cursor.fetchall()

    sales_col = None
    inv_col = None

    for col, role in schema:
        if role == "sales" and not sales_col:
            sales_col = col
        if role == "inventory" and not inv_col:
            inv_col = col

    # Auto-detect numeric columns
    cursor.execute(f"SHOW COLUMNS FROM `{t}`")
    all_cols = [c[0] for c in cursor.fetchall() if c[0] != "id"]

    def get_numeric_cols():
        numeric = []
        for c in all_cols:
            cursor.execute(f"SELECT `{c}` FROM `{t}` LIMIT 5")
            vals = cursor.fetchall()
            if all(v[0] is None or isinstance(v[0], (int, float)) for v in vals):
                numeric.append(c)
        return numeric

    if not sales_col:
        num_cols = get_numeric_cols()
        if not num_cols:
            cursor.close()
            return {"status": "no_numeric_columns"}
        sales_col = num_cols[0]

    if not inv_col:
        num_cols = get_numeric_cols()
        if sales_col in num_cols:
            num_cols.remove(sales_col)
        inv_col = num_cols[0] if num_cols else sales_col

    cursor.execute(f"SELECT `{sales_col}`, `{inv_col}` FROM `{t}`")
    rows = cursor.fetchall()
    df = pd.DataFrame(rows, columns=[sales_col, inv_col])

    X = df[[sales_col, inv_col]].fillna(0).values
    y = df[sales_col].shift(-1).fillna(df[sales_col].mean()).values

    model = RandomForestRegressor(n_estimators=80, random_state=42)
    model.fit(X, y)

    model_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "models")
    os.makedirs(model_dir, exist_ok=True)
    model_path = os.path.join(model_dir, f"demand_model_{dataset_id}.pkl")

    with open(model_path, "wb") as f:
        pickle.dump({
            "model": model,
            "feature_cols": [sales_col, inv_col],
            "table": t
        }, f)

    cursor.close()
    return {"status": "trained", "model_file": model_path}


# ---------------------------------------------------------------------
# PREDICT & STORE (FAST – BULK INSERT)
# ---------------------------------------------------------------------
def predict_batch_and_store(cnx, dataset_id):
    cursor = cnx.cursor(buffered=True)

    cursor.execute("SELECT table_name FROM uploaded_datasets WHERE id=%s", (dataset_id,))
    row = cursor.fetchone()
    if not row:
        cursor.close()
        return 0

    table = row[0]

    model_path = os.path.join(
        os.path.dirname(os.path.dirname(__file__)),
        "models",
        f"demand_model_{dataset_id}.pkl"
    )

    if not os.path.exists(model_path):
        cursor.close()
        return 0

    with open(model_path, "rb") as f:
        data = pickle.load(f)

    model = data["model"]
    feature_cols = data["feature_cols"]

    cursor.execute(f"SHOW COLUMNS FROM `{table}`")
    table_cols = [c[0] for c in cursor.fetchall()]
    for col in feature_cols:
        if col not in table_cols:
            cursor.close()
            return 0

    cursor.execute(
        f"SELECT id, {', '.join([f'`{c}`' for c in feature_cols])} FROM `{table}`"
    )
    rows = cursor.fetchall()

    ids = [r[0] for r in rows]
    X = [[0 if v is None else float(v) for v in r[1:]] for r in rows]

    preds = model.predict(np.array(X))

    cursor.execute("DELETE FROM uploaded_predictions WHERE dataset_id=%s", (dataset_id,))

    insert_sql = (
        "INSERT INTO uploaded_predictions (dataset_id, row_id, prediction) "
        "VALUES (%s, %s, %s)"
    )

    inserts = [(dataset_id, int(rid), float(p)) for rid, p in zip(ids, preds)]

    chunk_size = 5000
    for i in range(0, len(inserts), chunk_size):
        cursor.executemany(insert_sql, inserts[i:i + chunk_size])

    cnx.commit()
    cursor.close()
    return len(inserts)
