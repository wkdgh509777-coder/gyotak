/**
 * gyotak.longtiger.workers.dev → GitHub Pages 본체로 넘겨주는 짧은 주소.
 *
 * 앱 자체를 여기서 서빙하지 않고 넘기기만 하는 이유:
 *  - 필기·동기화 코드가 브라우저 저장소(localStorage)에 origin 별로 남는다.
 *    주소를 두 개 살리면 어느 쪽에서 열었느냐에 따라 다른 노트가 보인다.
 *  - 동기화 API 의 CORS 허용 목록도 github.io 하나만 유지하면 된다.
 *
 * 경로·쿼리는 그대로 붙여 보낸다. #code=... 조각은 서버에 안 오지만
 * 브라우저가 리다이렉트 뒤에 알아서 다시 붙이므로 동기화 링크도 그대로 동작한다.
 */
const TARGET = 'https://wkdgh509777-coder.github.io/gyotak';

export default {
  fetch(request) {
    const url = new URL(request.url);
    return Response.redirect(TARGET + url.pathname + url.search, 301);
  },
};
