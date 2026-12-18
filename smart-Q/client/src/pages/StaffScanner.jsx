import { useCallback, useEffect, useRef, useState } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { Camera, ScanLine } from 'lucide-react';
import api from '../services/api';
import DashboardLayout from '../layouts/DashboardLayout';
import Card from '../components/Card';
import Button from '../components/Button';

const StaffScanner = () => {
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const scannerRef = useRef(null);
  const scannerId = 'smartq-qr-reader';
  const checkIn = useCallback(async (value) => {
    try {
      const { data } = await api.post('/checkins/scan', { code: value });
      setMessage(data.message || 'Check-in successful.');
      setCode('');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to check in this QR code.');
    }
  }, []);

  useEffect(() => {
    if (!cameraEnabled) return undefined;
    const scanner = new Html5QrcodeScanner(scannerId, { fps: 8, qrbox: { width: 220, height: 220 } }, false);
    scannerRef.current = scanner;
    scanner.render((decodedText) => {
      setCode(decodedText);
      setCameraEnabled(false);
      checkIn(decodedText);
      scanner.clear().catch((error) => console.error('Unable to close QR camera:', error));
    }, () => {});
    return () => {
      if (scannerRef.current) {
        scannerRef.current.clear().catch((error) => console.error('Unable to close QR camera:', error));
        scannerRef.current = null;
      }
    };
  }, [cameraEnabled, checkIn]);

  const submit = async (event) => {
    event.preventDefault();
    await checkIn(code);
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-2xl space-y-5">
        <header><p className="text-xs font-bold uppercase tracking-widest text-indigo-400">Staff tools</p><h1 className="mt-2 text-3xl font-extrabold">QR check-in</h1><p className="mt-2 text-sm text-slate-400">Scan a token or appointment QR, or enter its code manually.</p></header>
        <Card title="Camera scanner" subtitle="Camera permission is requested only after you start scanning">
          {!cameraEnabled && <Button onClick={() => { setMessage(''); setCameraEnabled(true); }}><Camera size={16} className="mr-2" />Start camera</Button>}
          {cameraEnabled && <div id={scannerId} className="max-w-md overflow-hidden rounded-xl" />}
        </Card>
        <Card title="Manual entry" subtitle="Use this when the camera is unavailable">
          <form onSubmit={submit} className="space-y-3">
            <input value={code} onChange={(event) => setCode(event.target.value)} required placeholder="SMARTQ|QUEUE|token-id" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-3 text-sm" />
            <Button type="submit"><ScanLine size={16} className="mr-2" />Check in</Button>
          </form>
          {message && <p className="mt-4 text-sm text-indigo-300" role="status">{message}</p>}
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default StaffScanner;
