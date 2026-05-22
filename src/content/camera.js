async function startCamera() {
  const video = document.getElementById('webcam');
  const errorDiv = document.getElementById('error');
  
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        facingMode: "user"
      },
      audio: false
    });
    video.srcObject = stream;
    video.style.display = 'block';
    errorDiv.style.display = 'none';
  } catch (err) {
    console.error("Camera access failed in iframe:", err);
    video.style.display = 'none';
    errorDiv.style.display = 'flex';
  }
}

// Start camera capture
startCamera();
