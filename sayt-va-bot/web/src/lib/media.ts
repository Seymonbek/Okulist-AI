/**
 * Qo'l ishorasi uchun kamera oqimi (qurilmadagi qurilma/src/lib/media.ts dan).
 * Test davomida bitta oqim ochiladi; test ekrani yopilganda releaseCameraStream() chaqiriladi.
 */
let camStream: MediaStream | null = null
let camPending: Promise<MediaStream> | null = null

function isLive(stream: MediaStream | null): stream is MediaStream {
  return Boolean(stream && stream.getTracks().length > 0 && stream.getTracks().every((t) => t.readyState === 'live'))
}

export async function acquireCameraStream(): Promise<MediaStream> {
  if (isLive(camStream)) return camStream
  if (camPending) return camPending
  camPending = navigator.mediaDevices
    .getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
    })
    .then((s) => {
      camStream = s
      return s
    })
    .finally(() => {
      camPending = null
    })
  return camPending
}

export function releaseCameraStream(): void {
  camStream?.getTracks().forEach((t) => t.stop())
  camStream = null
}
