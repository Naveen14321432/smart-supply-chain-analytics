# backend/app.py
from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
import os, io, csv, mysql.connector, json, pickle, atexit, threading, time
import pandas as pd
from uuid import uuid4
from concurrent.futures import ThreadPoolExecutor
from backend.db.config import DB_HOST, DB_PORT, DB_USER, DB_PASS, DB_NAME
from backend.services.auto_upload import process_and_store_csv, detect_columns_and_train, predict_batch_and_store
from backend.services.analytics import (
    get_sample_rows,
    get_sales_trend,
    get_accuracy_metrics,
    get_forecast_next_days
)

app = Flask(__name__)
CORS(app)

def get_connection():
    return mysql.connector.connect(user=DB_USER, password=DB_PASS, host=DB_HOST, port=DB_PORT, database=DB_NAME)


# ----------------------
# Background job system
# ----------------------
executor = ThreadPoolExecutor(max_workers=2)
jobs = {}
jobs_lock = threading.Lock()

def _set_job(job_id, **kwargs):
    with jobs_lock:
        jobs.setdefault(job_id, {}).update(kwargs)

def _get_job(job_id):
    with jobs_lock:
        return jobs.get(job_id, None)

def _predict_task(dataset_id, job_id):
    """
    Worker wrapper to run predict_batch_and_store and update job status.
    """
    _set_job(job_id, status="running", started_at=time.time())
    try:
        cnx = get_connection()
        inserted = predict_batch_and_store(cnx, dataset_id)
        _set_job(job_id, status="done", finished_at=time.time(), result={"inserted": inserted})
    except Exception as e:
        _set_job(job_id, status="failed", finished_at=time.time(), error=str(e))
    finally:
        try:
            cnx.close()
        except:
            pass

# ensure executor shutdown at program exit
def _shutdown_executor():
    try:
        executor.shutdown(wait=False)
    except:
        pass

atexit.register(_shutdown_executor)

# ----------------------
# API endpoints
# ----------------------

@app.route('/upload-dataset', methods=['POST'])
def upload_dataset():
    try:
        file = request.files.get('file')
        name = request.form.get('name') or (file.filename if file else None)
        if not file:
            return jsonify({'error': 'no file'}), 400
        data = file.read().decode('utf-8', errors='ignore')
        import pandas as pd, io
        df = pd.read_csv(io.StringIO(data))

        cnx = get_connection()
        dataset_id, upload_info = process_and_store_csv(cnx, name, df)
        train_info = detect_columns_and_train(cnx, dataset_id)

        return jsonify({
            'dataset_id': dataset_id,
            'upload': upload_info,
            'train': train_info,
            'renamed_columns': upload_info.get("renamed_columns", [])
        })
    except Exception as e:
        print('Upload error:', e)
        return jsonify({'error': str(e)}), 500


@app.post('/predict/batch')
def predict_batch():
    """
    Starts a background job to run predictions. Returns job_id immediately.
    Frontend should poll /predict/status/<job_id>.
    """
    try:
        body = request.get_json()
        if not body:
            return jsonify({'error': 'missing body'}), 400
        dataset_id = int(body.get('dataset_id'))
        # create job entry
        job_id = str(uuid4())
        _set_job(job_id, status="queued", dataset_id=dataset_id, created_at=time.time())
        # submit to executor
        executor.submit(_predict_task, dataset_id, job_id)
        return jsonify({'job_id': job_id}), 202
    except Exception as e:
        print('Predict error (queue):', e)
        return jsonify({'error': str(e)}), 500


@app.get('/predict/status/<job_id>')
def predict_status(job_id):
    j = _get_job(job_id)
    if not j:
        return jsonify({'error': 'job_not_found'}), 404
    return jsonify(j)


@app.get("/download/predictions/<int:dataset_id>")
def download_predictions(dataset_id):
    """
    Returns CSV of predictions (row_id, prediction).
    """
    try:
        cnx = get_connection()
        cursor = cnx.cursor(buffered=True, dictionary=True)
        cursor.execute("SELECT row_id, prediction FROM uploaded_predictions WHERE dataset_id=%s ORDER BY row_id", (dataset_id,))
        rows = cursor.fetchall()
        cursor.close()
        cnx.close()
        if not rows:
            return jsonify({'error': 'no_predictions'}), 404

        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["row_id", "prediction"])
        for r in rows:
            writer.writerow([r["row_id"], r["prediction"]])
        output.seek(0)
        return send_file(
            io.BytesIO(output.getvalue().encode("utf-8")),
            mimetype="text/csv",
            as_attachment=True,
            download_name=f"predictions_{dataset_id}.csv"
        )
    except Exception as e:
        print("Download error:", e)
        return jsonify({"error": str(e)}), 500


@app.get("/download/predictions_enriched/<int:dataset_id>")
def download_predictions_enriched(dataset_id):
    """
    Enriched CSV with prev_predicted, pct_change, trend, moving averages, volatility
    """
    try:
        cnx = get_connection()
        cursor = cnx.cursor(buffered=True, dictionary=True)
        cursor.execute("SELECT row_id, prediction FROM uploaded_predictions WHERE dataset_id=%s ORDER BY row_id", (dataset_id,))
        rows = cursor.fetchall()
        cursor.close()
        cnx.close()
        if not rows:
            return jsonify({'error': 'no_predictions'}), 404

        dfp = pd.DataFrame(rows)
        dfp = dfp.sort_values("row_id").reset_index(drop=True)
        dfp['prev_predicted'] = dfp['prediction'].shift(1).fillna(dfp['prediction'])
        dfp['pct_change'] = ((dfp['prediction'] - dfp['prev_predicted']) / (dfp['prev_predicted'].abs() + 1e-9)) * 100

        def trend_label(x):
            if x > 1.0:
                return "up"
            if x < -1.0:
                return "down"
            return "stable"

        dfp['trend'] = dfp['pct_change'].apply(trend_label)
        dfp['ma_3'] = dfp['prediction'].rolling(window=3, min_periods=1).mean()
        dfp['ma_7'] = dfp['prediction'].rolling(window=7, min_periods=1).mean()
        dfp['vol_7'] = dfp['prediction'].rolling(window=7, min_periods=1).std().fillna(0)

        output = io.StringIO()
        dfp.to_csv(output, index=False)
        output.seek(0)
        return send_file(
            io.BytesIO(output.getvalue().encode("utf-8")),
            mimetype="text/csv",
            as_attachment=True,
            download_name=f"predictions_enriched_{dataset_id}.csv"
        )
    except Exception as e:
        print("Download enriched error:", e)
        return jsonify({"error": str(e)}), 500


@app.get("/analytics/samples/<int:dataset_id>")
def samples(dataset_id):
    return jsonify(get_sample_rows(dataset_id))


@app.get("/analytics/sales_trend")
def sales_trend():
    dataset_id = request.args.get("id", 1, type=int)
    return jsonify(get_sales_trend(dataset_id))


@app.get("/analytics/metrics")
def metrics():
    dataset_id = request.args.get("id", 1, type=int)
    return jsonify(get_accuracy_metrics(dataset_id))


@app.get("/analytics/forecast")
def forecast():
    dataset_id = request.args.get("id", 1, type=int)
    return jsonify(get_forecast_next_days(dataset_id))


@app.get("/datasets/latest")
def latest_dataset():
    cnx = get_connection()
    cursor = cnx.cursor(buffered=True, dictionary=True)
    cursor.execute("SELECT * FROM uploaded_datasets ORDER BY id DESC LIMIT 1")
    row = cursor.fetchone()
    cursor.close()
    cnx.close()
    if not row:
        return jsonify({})
    return jsonify(row)

@app.get("/datasets/<int:dataset_id>/schema")
def dataset_schema(dataset_id):
    try:
        cnx = get_connection()
        cursor = cnx.cursor(dictionary=True, buffered=True)
        cursor.execute("SELECT column_name, detected_role FROM uploaded_schema WHERE dataset_id=%s ORDER BY id", (dataset_id,))
        rows = cursor.fetchall()
        cursor.close()
        cnx.close()
        return jsonify(rows)
    except Exception as e:
        print("Schema error:", e)
        return jsonify({"error": str(e)}), 500


if __name__ == '__main__':
    # ensure DB exists
    try:
        import mysql.connector
        cfg = __import__('backend.db.config', fromlist=['DB_HOST'])
        cnx = mysql.connector.connect(user=cfg.DB_USER, password=cfg.DB_PASS, host=cfg.DB_HOST, port=cfg.DB_PORT)
        cursor = cnx.cursor()
        cursor.execute(f"CREATE DATABASE IF NOT EXISTS {cfg.DB_NAME}")
        cursor.close(); cnx.close()
    except Exception as e:
        print('DB init warning:', e)

    app.run(host='0.0.0.0', port=5000, debug=True)
