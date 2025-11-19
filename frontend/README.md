Smart Supply Chain — Premium Frontend (Full)
-------------------------------------------

This frontend is a Vite + React + Tailwind project pre-wired to work with the backend at http://127.0.0.1:5000 (change .env if necessary).

Quick start:
1. cd frontend_full_premium
2. npm install
3. npm run dev
4. Open http://localhost:5173

Notes:
- If `npm install` fails due to permissions or OneDrive, move the folder to a local path like C:\projects\frontend and run from there.
- The app expects backend endpoints:
  - POST /upload-dataset
  - POST /predict/batch
  - GET /download/predictions/:dataset_id
  - GET /analytics/samples/:dataset_id
  - GET /analytics/sales_trend  (used for chart data)
