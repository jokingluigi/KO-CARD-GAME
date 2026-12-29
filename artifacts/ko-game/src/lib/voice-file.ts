/**
 * 관리자가 올리거나 녹음한 목소리를 게임에 넣기 좋게 다듬는다.
 * 앞뒤 조용한 부분을 자르고, 크기를 맞추고, 가벼운 WAV(모노 24kHz)로 만든다.
 */
const RATE = 24000, QUIET = 0.02, MAX_SECONDS = 12;

/** 앞뒤 조용한 구간을 뺀 [시작, 끝) */
export function speechSpan(data: Float32Array, rate: number): [number, number] {
  let peak = 0;
  for (const value of data) peak = Math.max(peak, Math.abs(value));
  if (peak < 0.003) return [0, 0];
  const limit = Math.max(0.003, peak * QUIET);
  let start = 0, end = data.length;
  while (start < end && Math.abs(data[start]!) < limit) start++;
  while (end > start && Math.abs(data[end - 1]!) < limit) end--;
  return [Math.max(0, start - Math.floor(rate * 0.01)), Math.min(data.length, end + Math.floor(rate * 0.12))];
}

/** 말소리의 평균 크기를 기본 목소리와 맞추는 배율(조용한 틈은 빼고 잰다). 가장 큰 순간이 0.95를 넘지 않게 한다. */
export function voiceGain(data: Float32Array, rate: number, target = 0.135): number {
  const size = Math.max(1, Math.floor(rate * 0.03)), levels: number[] = [];
  let peak = 0;
  for (let at = 0; at < data.length; at += size) {
    let sum = 0, count = 0;
    for (let i = at; i < Math.min(data.length, at + size); i++) { sum += data[i]! * data[i]!; peak = Math.max(peak, Math.abs(data[i]!)); count++; }
    levels.push(Math.sqrt(sum / count));
  }
  const loud = levels.sort((a, b) => b - a).slice(0, Math.max(1, Math.ceil(levels.length * 0.4)));
  const level = loud.reduce((sum, value) => sum + value, 0) / loud.length;
  if (!(level > 0) || !(peak > 0)) return 1;
  return Math.min(target / level, 0.95 / peak, 12);
}

export function wavBlob(data: Float32Array, rate: number): Blob {
  const view = new DataView(new ArrayBuffer(44 + data.length * 2));
  const word = (at: number, text: string) => { for (let i = 0; i < text.length; i++) view.setUint8(at + i, text.charCodeAt(i)); };
  word(0, "RIFF"); view.setUint32(4, 36 + data.length * 2, true); word(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); word(36, "data"); view.setUint32(40, data.length * 2, true);
  data.forEach((value, i) => view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, value)) * 32767), true));
  return new Blob([view.buffer], { type: "audio/wav" });
}

/** 소리 파일(mp3·wav·ogg·m4a·녹음)을 읽어 다듬은 WAV 파일로 돌려준다. */
export async function prepareVoiceFile(source: Blob, name = "voice"): Promise<{ file: File; seconds: number }> {
  const Ctor = window.OfflineAudioContext;
  if (!Ctor) throw new Error("이 브라우저에서는 소리를 다듬을 수 없어요. 크롬에서 해 주세요.");
  const bytes = await source.arrayBuffer();
  const decoded = await new Ctor(1, 1, RATE).decodeAudioData(bytes).catch(() => { throw new Error("소리 파일을 읽지 못했어요. mp3나 wav 파일로 올려 주세요."); });
  const mix = new Float32Array(decoded.length);
  for (let c = 0; c < decoded.numberOfChannels; c++) decoded.getChannelData(c).forEach((value, i) => { mix[i]! += value / decoded.numberOfChannels; });
  const [start, end] = speechSpan(mix, decoded.sampleRate);
  if (end - start < decoded.sampleRate * 0.08) throw new Error("소리가 거의 들리지 않아요. 조금 더 크게 녹음해 주세요.");
  const cut = mix.slice(start, end), seconds = cut.length / decoded.sampleRate;
  if (seconds > MAX_SECONDS) throw new Error(`대사 한 줄은 ${MAX_SECONDS}초까지만 넣을 수 있어요. (지금 ${Math.round(seconds)}초)`);
  const gain = voiceGain(cut, decoded.sampleRate), fade = Math.min(cut.length, Math.floor(decoded.sampleRate * 0.03));
  for (let i = 0; i < cut.length; i++) cut[i]! *= gain;
  for (let i = 0; i < fade; i++) cut[cut.length - 1 - i]! *= i / fade;
  return { file: new File([wavBlob(cut, decoded.sampleRate)], `${name}.wav`, { type: "audio/wav" }), seconds };
}
