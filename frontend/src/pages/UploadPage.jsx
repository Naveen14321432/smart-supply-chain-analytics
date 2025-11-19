// src/pages/UploadPage.jsx
import React, { useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";

const API = import.meta.env.VITE_API || "http://127.0.0.1:5000";

export default function UploadPage() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [status, setStatus] = useState("");
  const [renameWarnings, setRenameWarnings] = useState([]);

  const navigate = useNavigate();

  // ----------------------------
  // File selection + preview
  // ----------------------------
  const handleFile = (e) => {
    const f = e.target.files[0];
    setFile(f);

    if (!f) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target.result;
      setPreview(text.split("\n").slice(0, 10).join("\n")); // show first 10 lines
    };
    reader.readAsText(f);
  };

  // ----------------------------
  // Upload → Backend
  // ----------------------------
  const upload = async () => {
    if (!file) {
      alert("Please select a CSV file first.");
      return;
    }

    setStatus("Uploading...");
    setRenameWarnings([]);

    try {
      const form = new FormData();
      form.append("file", file);
      form.append("name", file.name);

      const res = await axios.post(`${API}/upload-dataset`, form, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const data = res.data;

      setStatus(`Uploaded. Dataset ID: ${data.dataset_id}`);

      // ----------------------------------------------------
      // Show BACKEND column rename warnings to the user
      // ----------------------------------------------------
const renames = data.renamed_columns || data.upload?.renamed_columns || [];

if (Array.isArray(renames) && renames.length > 0) {
    setRenameWarnings(renames);
    alert(
      "Some column names were automatically shortened or cleaned.\n\n" +
      renames.map(r => `• ${r.original} → ${r.final} (${r.reason})`).join("\n")
    );
}


      // Go to dashboard after upload
      setTimeout(() => navigate("/"), 500);

    } catch (e) {
      console.error("Upload failed:", e);

      const msg =
        e.response?.data?.error ||
        e.message ||
        "Unknown error during upload";

      setStatus("Upload failed: " + msg);

      alert("Upload failed:\n" + msg);
    }
  };

  // ----------------------------
  // UI
  // ----------------------------
  return (
    <div>
      <h1 style={{ marginBottom: 12 }}>Upload Dataset</h1>

      <div className="card">
        <input
          className="input"
          type="file"
          accept=".csv"
          onChange={handleFile}
        />

        {preview && (
          <div
            style={{
              marginTop: 10,
              whiteSpace: "pre-wrap",
              fontSize: 13,
              maxHeight: 180,
              overflow: "auto",
            }}
          >
            {preview}
          </div>
        )}

        <button className="btn" style={{ marginTop: 12 }} onClick={upload}>
          Upload & Train
        </button>

        <div style={{ marginTop: 10, color: "#9aaec3" }}>{status}</div>

        {/* Column rename warnings (visible in page also, not only pop-up) */}
        {renameWarnings.length > 0 && (
          <div
            style={{
              marginTop: 15,
              padding: 10,
              background: "rgba(255,255,255,0.05)",
              borderRadius: 6,
              fontSize: 13,
              color: "#f6c177",
            }}
          >
            <strong>Column Renames Applied:</strong>
            <ul style={{ marginTop: 5 }}>
              {renameWarnings.map((r, idx) => (
                <li key={idx}>
                  {r.original} → <strong>{r.final}</strong>{" "}
                  <em>({r.reason})</em>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
