import { useEffect, useRef, useState } from 'react';
import * as faceapi from 'face-api.js';

export default function Register() {
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [name, setName] = useState('');
  const [status, setStatus] = useState('Load camera and take a snapshot');
  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const loadModels = async () => {
      const MODEL_URL = import.meta.env.BASE_URL + '/models';
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
      ]);
      setModelsLoaded(true);
    };
    loadModels();
  }, []);

  const openCamera = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
    const video = videoRef.current;
    video.srcObject = stream;
    await video.play();
  };

  const takeSnapshotAndRegister = async () => {
    if (!name.trim()) {
      setStatus('Enter a name first');
      return;
    }
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const detection = await faceapi
      .detectSingleFace(canvas)
      .withFaceLandmarks()
      .withFaceDescriptor();

    if (!detection) {
      setStatus('No face detected. Try again.');
      return;
    }

    const descriptor = Array.from(detection.descriptor);

    const res = await fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim(), descriptor })
    });

    if (!res.ok) {
      setStatus('Registration failed');
      return;
    }

    setStatus('Registered successfully');
  };

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-2xl shadow-xl p-8">
          <div className="text-center mb-8">
            <h1 className="text-4xl font-extrabold text-gray-900 mb-2">Register Face</h1>
            <p className="text-lg text-gray-600">Add a new face to the recognition system</p>
          </div>

          <div className="space-y-6">
            <div className="bg-gray-50 rounded-xl p-6">
              <div className="flex flex-col sm:flex-row gap-4 items-center mb-6">
                <div className="w-full sm:flex-1">
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Name</label>
                  <input 
                    className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors" 
                    value={name} 
                    onChange={e => setName(e.target.value)} 
                    placeholder="Enter your name" 
                  />
                </div>
                <div className="flex gap-3 w-full sm:w-auto">
                  <button 
                    disabled={!modelsLoaded} 
                    className="flex-1 sm:flex-none px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors disabled:opacity-50 disabled:hover:bg-blue-600" 
                    onClick={openCamera}
                  >
                    Open Camera
                  </button>
                  <button 
                    disabled={!modelsLoaded} 
                    className="flex-1 sm:flex-none px-6 py-3 bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg transition-colors disabled:opacity-50 disabled:hover:bg-green-600" 
                    onClick={takeSnapshotAndRegister}
                  >
                    Capture & Register
                  </button>
                </div>
              </div>
              
              <div className="text-sm font-medium text-center mb-4 p-2 rounded-lg bg-blue-50 text-blue-700">
                {status}
              </div>

              <div className="relative rounded-lg overflow-hidden shadow-md">
                <video ref={videoRef} className="w-full h-full object-cover" />
                <canvas ref={canvasRef} className="absolute inset-0" />
              </div>
            </div>

            <div className="text-center">
              <a 
                className="inline-flex items-center text-blue-600 hover:text-blue-800 font-medium transition-colors" 
                href="/detect"
              >
                <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
                </svg>
                Go to Detection Page
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
