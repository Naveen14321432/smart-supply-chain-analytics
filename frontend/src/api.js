// src/api.js
import axios from 'axios';

const API_URL = import.meta.env.VITE_API || 'http://127.0.0.1:5000';

const client = axios.create({
  baseURL: API_URL,
  timeout: 1200000,   // your extended timeout
  headers: { 'Accept': 'application/json' }
});

export default {
  client,

  // ========= DASHBOARD BASIC ENDPOINTS =========
  getLatestDataset() {
    return client.get('/datasets/latest');
  },
  getSamples(id) {
    return client.get(`/analytics/samples/${id}`);
  },
  getSalesTrend(id) {
    return client.get(`/analytics/sales_trend?id=${id}`);
  },
  getMetrics(id) {
    return client.get(`/analytics/metrics?id=${id}`);
  },
  getForecast(id) {
    return client.get(`/analytics/forecast?id=${id}`);
  },

  // ========= ⭐ NEW: BACKGROUND JOB SYSTEM ⭐ =========
  startBatchJob(datasetId) {
    return client.post('/predict/batch', { dataset_id: Number(datasetId) });
  },

  getBatchStatus(jobId) {
    return client.get(`/predict/status/${jobId}`);
  },
  runBatch: (id) => client.post('/predict/batch', { dataset_id: Number(id) }),
  // downloads
  downloadRawPredictions: (id, asBlob = true) => client.get(`/download/predictions/${id}`, { responseType: asBlob ? 'blob' : 'text' }),
  downloadEnriched: (id) => client.get(`/download/predictions_enriched/${id}`, { responseType: 'blob' }),
  // dataset schema
  getDatasetSchema: (id) => client.get(`/datasets/${id}/schema`),
};
