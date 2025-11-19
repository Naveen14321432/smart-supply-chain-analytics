// src/components/KPI.jsx
import React from 'react';

export default function KPI({ title, value, subtitle }) {
  return (
    <div className="kpi-card" style={{
      padding: 16,
      borderRadius: 12,
      background: 'linear-gradient(180deg, rgba(255,255,255,0.02), rgba(0,0,0,0.06))',
      boxShadow: '0 6px 18px rgba(0,0,0,0.6)',
      minWidth: 160
    }}>
      <div style={{ fontSize: 12, color: '#9fb0c9', marginBottom: 8 }}>{title}</div>
      <div style={{ fontSize: 28, fontWeight: 700 }}>{value}</div>
      {subtitle && <div style={{ fontSize: 12, color:'#7f9bb2', marginTop:6 }}>{subtitle}</div>}
    </div>
  );
}
