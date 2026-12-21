import { stripVTControlCharacters } from "node:util";
/** CI의 굵기/색상 코드가 Local과 콜론 사이를 갈라도 같은 로컬 시작 주소로 인식한다. */
export function previewReady(output, port = 5197) {
  return stripVTControlCharacters(output).includes(`http://127.0.0.1:${port}/`);
}
