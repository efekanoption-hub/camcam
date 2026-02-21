import React, { useState, useEffect, useRef } from 'react';
import {
  Home,
  Plus,
  BarChart2,
  Scan,
  X,
  Receipt,
  ChevronRight,
  Download,
  Trash2,
  Calendar,
  Tag,
  CreditCard,
  History
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { createWorker } from 'tesseract.js';
import * as XLSX from 'xlsx';
import './App.css';

const App = () => {
  const [receipts, setReceipts] = useState(() => {
    const savedReceipts = localStorage.getItem('camfis_receipts');
    return savedReceipts ? JSON.parse(savedReceipts) : [];
  });

  const [activeTab, setActiveTab] = useState('home');
  const [isScanning, setIsScanning] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    localStorage.setItem('camfis_receipts', JSON.stringify(receipts));
  }, [receipts]);

  useEffect(() => {
    if (isScanning) {
      const initCamera = async () => {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' }
          });
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
          }
        } catch (err) {
          console.error("Camera access denied", err);
          alert("Kamera izni reddedildi. Lütfen tarayıcı ayarlarından izin verin.");
          setIsScanning(false);
        }
      };
      initCamera();
    }
  }, [isScanning]);

  const totalAmount = receipts.reduce((acc, curr) => acc + curr.amount, 0);
  const totalBalance = totalAmount.toLocaleString('tr-TR', { minimumFractionDigits: 2 });

  const startCamera = () => {
    setIsScanning(true);
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const tracks = videoRef.current.srcObject.getTracks();
      tracks.forEach(track => track.stop());
    }
    setIsScanning(false);
  };

  const captureAndScan = async () => {
    if (!videoRef.current) return;

    setIsLoading(true);
    const canvas = canvasRef.current;
    const video = videoRef.current;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    const imageData = canvas.toDataURL('image/jpeg');
    stopCamera();

    try {
      const worker = await createWorker('tur+eng');
      const { data: { text } } = await worker.recognize(imageData);
      await worker.terminate();

      processOCR(text);
    } catch (err) {
      console.error("OCR error", err);
      alert("Fiş okunamadı. Tekrar deneyin.");
    } finally {
      setIsLoading(false);
    }
  };

  const processOCR = (text) => {
    console.log("Extracted Text:", text);
    const lines = text.split('\n');
    let amount = 0;
    let name = "Yeni Fiş";

    const totalMatch = text.match(/(TOPLAM|TOTAL|GENEL)\s*[:=]?\s*(\d+[,.]\d{2})/i);
    if (totalMatch) {
      amount = parseFloat(totalMatch[2].replace(',', '.'));
    } else {
      const amounts = text.match(/\d+[,.]\d{2}/g);
      if (amounts) {
        const floatAmounts = amounts.map(a => parseFloat(a.replace(',', '.')));
        amount = Math.max(...floatAmounts);
      }
    }

    const firstLine = lines.find(l => l.trim().length > 3);
    if (firstLine) name = firstLine.trim();

    const newReceipt = {
      id: Date.now(),
      name: name,
      date: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }),
      amount: amount || 0,
      vat: (amount * 0.10).toFixed(2), // Tahmini %10 KDV
      category: 'Genel'
    };

    setReceipts([newReceipt, ...receipts]);
  };

  const deleteReceipt = (id, e) => {
    e.stopPropagation();
    if (window.confirm('Bu fişi silmek istediğinize emin misiniz?')) {
      setReceipts(receipts.filter(r => r.id !== id));
    }
  };

  const exportToExcel = () => {
    const dataToExport = receipts.map(r => ({
      'Market/Mağaza': r.name,
      'Tarih': r.date,
      'Kategori': r.category,
      'KDV (₺)': r.vat,
      'Toplam Tutar (₺)': r.amount
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Fişler");

    XLSX.writeFile(workbook, `CamFis_Raporu_${new Date().toLocaleDateString('tr-TR')}.xlsx`);
  };

  return (
    <div className="app-container">
      {/* Header Section */}
      <div className="header-gradient">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div>
            <h3 style={{ fontSize: '24px', fontWeight: '700', letterSpacing: '-0.5px' }}>CamFiş</h3>
            <p style={{ fontSize: '13px', opacity: 0.8 }}>Fişlerini tara, harcamalarını yönet</p>
          </div>
          <div className="receipt-icon" style={{ background: 'rgba(255,255,255,0.2)', color: 'white' }}>
            <Receipt size={24} />
          </div>
        </div>

        <div className="balance-card">
          <p className="balance-title">TOPLAM HARCAMA</p>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h1 className="balance-amount">{totalBalance} ₺</h1>
            <div className="excel-export-btn" onClick={exportToExcel}>
              <Download size={18} />
              <span>Excel'e Aktar</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="main-content">
        {activeTab === 'home' && (
          <>
            <div className="section-title">
              <h2>Son Fişler</h2>
              {receipts.length > 0 && <p style={{ fontSize: '13px', color: 'var(--primary)', fontWeight: '600' }}>Tümünü Gör</p>}
            </div>

            {receipts.length === 0 ? (
              <div className="empty-state">
                <Receipt size={48} style={{ opacity: 0.2, marginBottom: 16 }} />
                <p>Henüz fiş eklenmemiş</p>
                <button className="primary-btn" onClick={startCamera} style={{ marginTop: 16 }}>
                  İlk Fişini Tara
                </button>
              </div>
            ) : (
              <AnimatePresence>
                {receipts.map((item, index) => (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ delay: index * 0.05 }}
                    className="receipt-item"
                    onClick={() => setSelectedReceipt(item)}
                  >
                    <div className="receipt-icon">
                      <Tag size={20} />
                    </div>
                    <div className="receipt-info">
                      <p className="receipt-name">{item.name}</p>
                      <p className="receipt-date">{item.date} • {item.category}</p>
                    </div>
                    <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                      <p className="receipt-amount">{item.amount.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺</p>
                      <button className="delete-btn" onClick={(e) => deleteReceipt(item.id, e)}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
          </>
        )}

        {activeTab === 'history' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="section-title">
              <h2>Harcama Geçmişi</h2>
            </div>

            <div className="stats-grid">
              <div className="stat-card">
                <p className="stat-label">Toplam Fiş</p>
                <p className="stat-value">{receipts.length}</p>
              </div>
              <div className="stat-card">
                <p className="stat-label">Toplam KDV</p>
                <p className="stat-value">
                  {receipts.reduce((acc, curr) => acc + parseFloat(curr.vat), 0).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺
                </p>
              </div>
            </div>

            <div className="section-title" style={{ marginTop: 24 }}>
              <h2>Kategori Dağılımı</h2>
            </div>

            {['Market', 'Ulaşım', 'Yemek', 'Alışveriş', 'Genel'].map((cat) => {
              const catTotal = receipts.filter(r => r.category === cat || (cat === 'Genel' && r.category === 'General')).reduce((a, b) => a + b.amount, 0);
              const percentage = totalAmount === 0 ? 0 : Math.round((catTotal / totalAmount) * 100);

              if (catTotal === 0 && cat !== 'Genel') return null;

              return (
                <div key={cat} className="category-item">
                  <div className="category-icon">
                    <div style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--primary)' }}></div>
                  </div>
                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: '14px', fontWeight: '600' }}>{cat}</p>
                    <div className="progress-bar">
                      <div className="progress-fill" style={{ width: `${percentage}%` }}></div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <p style={{ fontSize: '14px', fontWeight: '700' }}>{catTotal.toLocaleString('tr-TR')} ₺</p>
                    <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>%{percentage}</p>
                  </div>
                </div>
              )
            })}
          </motion.div>
        )}
      </main>

      {/* Bottom Navigation */}
      <nav className="bottom-nav">
        <div className={`nav-item ${activeTab === 'home' ? 'active' : ''}`} onClick={() => setActiveTab('home')}>
          <Home size={24} />
          <span>Ana Sayfa</span>
        </div>

        <div className="scan-button-container" onClick={startCamera}>
          <div className="scan-btn">
            <Scan size={28} />
          </div>
          <span className="scan-label">Tara</span>
        </div>

        <div className={`nav-item ${activeTab === 'history' ? 'active' : ''}`} onClick={() => setActiveTab('history')}>
          <History size={24} />
          <span>Geçmiş</span>
        </div>
      </nav>

      {/* Scanner Modal */}
      {isScanning && (
        <div className="scanner-overlay">
          <div className="scanner-header">
            <button onClick={stopCamera} style={{ background: 'transparent', border: 'none', color: 'white' }}>
              <X size={28} />
            </button>
            <p style={{ fontWeight: '600' }}>Fiş Tara</p>
            <div style={{ width: 28 }}></div>
          </div>

          <div className="camera-preview">
            <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            <div className="scan-frame"></div>
          </div>

          <div className="scanner-actions">
            <button className="capture-btn" onClick={captureAndScan}>
              <div className="capture-btn-inner"></div>
            </button>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      <AnimatePresence>
        {selectedReceipt && (
          <div className="modal-overlay" onClick={() => setSelectedReceipt(null)}>
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="detail-modal"
              onClick={e => e.stopPropagation()}
            >
              <div className="modal-handle"></div>
              <div className="modal-header">
                <h2>Fiş Detayı</h2>
                <button className="close-modal" onClick={() => setSelectedReceipt(null)}>
                  <X size={20} />
                </button>
              </div>

              <div className="modal-content">
                <div className="detail-header">
                  <div className="detail-icon">
                    <Receipt size={32} />
                  </div>
                  <h3>{selectedReceipt.name}</h3>
                  <p className="detail-amount">{selectedReceipt.amount.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺</p>
                </div>

                <div className="detail-grid">
                  <div className="detail-item">
                    <Calendar size={18} className="item-icon" />
                    <div>
                      <p className="item-label">Tarih</p>
                      <p className="item-value">{selectedReceipt.date}</p>
                    </div>
                  </div>
                  <div className="detail-item">
                    <Tag size={18} className="item-icon" />
                    <div>
                      <p className="item-label">Kategori</p>
                      <p className="item-value">{selectedReceipt.category}</p>
                    </div>
                  </div>
                  <div className="detail-item">
                    <History size={18} className="item-icon" />
                    <div>
                      <p className="item-label">KDV Dahil</p>
                      <p className="item-value">{selectedReceipt.vat} ₺</p>
                    </div>
                  </div>
                  <div className="detail-item">
                    <CreditCard size={18} className="item-icon" />
                    <div>
                      <p className="item-label">Ödeme Yöntemi</p>
                      <p className="item-value">Nakit/Kart</p>
                    </div>
                  </div>
                </div>

                <button className="delete-full-btn" onClick={(e) => {
                  deleteReceipt(selectedReceipt.id, e);
                  setSelectedReceipt(null);
                }}>
                  <Trash2 size={18} />
                  <span>Fişi Sil</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Loading Overlay */}
      {isLoading && (
        <div className="loading-overlay">
          <div className="spinner"></div>
          <p>Fiş İşleniyor...</p>
          <p style={{ fontSize: '12px', opacity: 0.7, marginTop: 8 }}>Yapay zeka verileri analiz ediyor</p>
        </div>
      )}

      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </div>
  );
};

export default App;
