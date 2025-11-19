#!/usr/bin/env python3
import mysql.connector
from backend.db.config import DB_HOST, DB_PORT, DB_USER, DB_PASS, DB_NAME

def main():
    cnx = mysql.connector.connect(user=DB_USER, password=DB_PASS, host=DB_HOST, port=DB_PORT)
    cursor = cnx.cursor()
    cursor.execute(f"CREATE DATABASE IF NOT EXISTS {DB_NAME} DEFAULT CHARACTER SET 'utf8'")
    cnx.database = DB_NAME

    cursor.execute('''CREATE TABLE IF NOT EXISTS uploaded_datasets (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255),
        table_name VARCHAR(255),
        uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )''')

    cursor.execute('''CREATE TABLE IF NOT EXISTS uploaded_schema (
        id INT AUTO_INCREMENT PRIMARY KEY,
        dataset_id INT,
        column_name VARCHAR(255),
        detected_role VARCHAR(255)
    )''')

    cursor.execute('''CREATE TABLE IF NOT EXISTS uploaded_predictions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        dataset_id INT,
        row_id INT,
        prediction DOUBLE
    )''')

    # index to speed queries by dataset_id
    try:
        cursor.execute('CREATE INDEX IF NOT EXISTS idx_uploaded_predictions_dataset ON uploaded_predictions(dataset_id)')
    except Exception:
        # older MySQL may not support IF NOT EXISTS for CREATE INDEX
        # attempt to create, ignore errors
        try:
            cursor.execute('CREATE INDEX idx_uploaded_predictions_dataset ON uploaded_predictions(dataset_id)')
        except Exception:
            pass

    cnx.commit()
    cursor.close()
    cnx.close()
    print('DB initialized (uploaded_datasets, uploaded_schema, uploaded_predictions)')

if __name__ == '__main__':
    main()
