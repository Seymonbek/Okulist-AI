/**
 * Kamera va mikrofon oqimlari butun test davomida BITTA marta ochiladi.
 *
 * Nega: avval har ekran (tayyorgarlik, o'ng ko'z testi, chap ko'z testi) va har pauza
 * kamera/mikrofonni yopib, qaytadan ochardi. iPad Safari'da bu sekin, ba'zan kamera qora
 * kadr beradi, teginishsiz yaratilgan audio esa "uxlab" qoladi — ikkinchi ko'z testida
 * ovoz eshitilmasligi va qotishning asosiy sababi shu edi.
 *
 * Oqimlar App.tsx da bemor test ekranlaridan chiqqanda (rang testi, natija, bosh ekran) yopiladi.
 */

let micStream: MediaStream | null = null
let micPending: Promise<MediaStream> | null = null
let camStream: MediaStream | null = null
let camPending: Promise<MediaStream> | null = null

function isLive(stream: MediaStream | null): stream is MediaStream {
  return Boolean(stream && stream.getTracks().length > 0 && stream.getTracks().every((t) => t.readyState === 'live'))
}

export async function acquireMicStream(): Promise<MediaStream> {
  if (isLive(micStream)) return micStream
  if (micPending) return micPending
  micPending = navigator.mediaDevices
    .getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    })
    .then((s) => {
      micStream = s
      return s
    })
    .finally(() => {
      micPending = null
    })
  return micPending
}

export async function acquireCameraStream(): Promise<MediaStream> {
  if (isLive(camStream)) return camStream
  if (camPending) return camPending
  camPending = navigator.mediaDevices
    .getUserMedia({
      // Yuqori sifat: uzoqdan ham ko'z ajralib ko'rinsin (kesish shu kadrdan olinadi)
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

export function releaseMicStream(): void {
  micStream?.getTracks().forEach((t) => t.stop())
  micStream = null
}

export function releaseCameraStream(): void {
  camStream?.getTracks().forEach((t) => t.stop())
  camStream = null
}
