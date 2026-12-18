/**
 * msdsSection2Capture.js — MSDS 2번 항목의 "그림문자 칸"을 이미지로 잘라 Gemini에 함께 보내기
 *
 * 텍스트 모드(pdf-text)에서도 항상 호출한다. 그림문자는 아이콘 이미지라 텍스트로는 안 잡히므로,
 * 같은 Gemini 요청에 작은 크롭 이미지 1장을 동봉한다(추가 API 호출 없음).
 *
 * 탐색 순서(좁을수록 판독 정확도↑, 용량↓)
 *   1) pictogram-row : "그림문자" 라벨 줄 ~ "신호어" 줄 사이 (페이지 경계면 다음 페이지 상단까지)
 *   2) section2      : "2. 유해성·위험성" ~ "3. 구성성분" 사이
 *   3) pages         : 1~2페이지 전체 (텍스트가 없는 스캔본 등)
 *
 * 사용:
 *   const pic = await MsdsSection2.capture(pdfDoc);
 *   payload.images = [{ role: 'pictogram', kind: pic.kind, mimeType: pic.mimeType, data: pic.data }];
 *
 * pdf.js v3~v5 공용. 브라우저 전역 MsdsSection2 하나만 만든다.
 */
var MsdsSection2 = (function () {
  'use strict';

  // 공백을 모두 뺀 줄 텍스트에 적용
  var START_RE = /^(?:SECTION|섹션|항목|제)?(?:2|Ⅱ|II)(?:항)?[.)．:：\-–—]?(?:유해|위험|hazard)/i;
  var END_RE = /^(?:SECTION|섹션|항목|제)?(?:3|Ⅲ|III)(?:항)?[.)．:：\-–—]?(?:구성|성분|composition|information|명칭)/i;
  var PICTO_RE = /그림문자|pictogram|hazardsymbol/i;
  var AFTER_PICTO_RE = /신호어|signalword|유해[·ㆍ.\-]?위험문구|hazardstatement|예방조치문구|precautionary/i;

  var PAD_ABOVE = 36;   // pt. 아이콘이 라벨보다 위로 튀어나오는 만큼
  var ROW_H = 150;      // pt. "신호어" 줄을 못 찾았을 때 그림문자 칸 높이 추정치

  function compact(s) { return String(s).replace(/\s+/g, ''); }

  /** pdf.js 텍스트 조각 → 줄. items: [{str, x, y(기준선, 위에서부터 pt), h(글자 높이)}] */
  function groupLines(items) {
    var sorted = items.filter(function (it) { return it.str && it.str.trim(); })
      .sort(function (a, b) { return a.y - b.y || a.x - b.x; });
    var lines = [];
    sorted.forEach(function (it) {
      var tol = Math.max(2, it.h * 0.45);
      var line = null;
      for (var i = lines.length - 1; i >= 0 && i >= lines.length - 4; i--) {
        if (Math.abs(lines[i].y - it.y) <= tol) { line = lines[i]; break; }
      }
      if (!line) { line = { y: it.y, items: [] }; lines.push(line); }
      line.items.push(it);
    });
    lines.forEach(function (l) {
      l.items.sort(function (a, b) { return a.x - b.x; });
      l.text = l.items.map(function (i) { return i.str; }).join(' ');
      l.compact = compact(l.text);
      l.top = Math.min.apply(null, l.items.map(function (i) { return i.y - i.h; }));
      l.bottom = Math.max.apply(null, l.items.map(function (i) { return i.y + i.h * 0.25; }));
    });
    return lines;
  }

  /** pages: [{pageNum, height, lines}] → 2번 항목 시작/끝, 그림문자 라벨, 그 다음 라벨 위치 */
  function findSections(pages) {
    var start = null, end = null, picto = null, after = null;
    outer:
    for (var p = 0; p < pages.length; p++) {
      var ls = pages[p].lines;
      for (var i = 0; i < ls.length; i++) {
        var L = ls[i], pos = { page: p, top: L.top, bottom: L.bottom, text: L.text };
        if (!start) { if (START_RE.test(L.compact)) start = pos; continue; }
        if (END_RE.test(L.compact)) { end = pos; break outer; }
        if (!picto) { if (PICTO_RE.test(L.compact)) picto = pos; continue; }
        if (!after && AFTER_PICTO_RE.test(L.compact) &&
            (pos.page > picto.page || pos.top > picto.bottom)) after = pos;
      }
    }
    return { start: start, end: end, picto: picto, afterPicto: after };
  }

  /** 잘라낼 영역(pt, 페이지 위에서부터) 계획 */
  function planRegions(pages, f) {
    function R(p, y0, y1) {
      return { pageNum: pages[p].pageNum, y0: Math.max(0, y0), y1: Math.min(pages[p].height, y1) };
    }
    if (f.picto) {
      var p = f.picto.page, H = pages[p].height;
      var floor = (f.start && f.start.page === p) ? f.start.top : 0;
      var y0 = Math.max(f.picto.top - PAD_ABOVE, floor);
      var regions;
      if (f.afterPicto && f.afterPicto.page === p) {
        regions = [R(p, y0, f.afterPicto.top - 2)];
      } else {
        regions = [R(p, y0, f.picto.bottom + ROW_H)];
        // 그림문자 칸이 페이지 아래에 걸린 경우 다음 페이지 윗부분을 붙인다
        if (f.picto.bottom + ROW_H > H && p + 1 < pages.length) {
          var nextEnd = (f.afterPicto && f.afterPicto.page === p + 1) ? f.afterPicto.top - 2 : ROW_H;
          regions.push(R(p + 1, 0, nextEnd));
        }
      }
      return { kind: 'pictogram-row', regions: regions };
    }
    if (f.start) {
      var s = f.start, regs = [];
      if (f.end && f.end.page === s.page) {
        regs.push(R(s.page, s.top - 4, f.end.top - 2));
      } else {
        regs.push(R(s.page, s.top - 4, pages[s.page].height));
        if (s.page + 1 < pages.length) {
          var e = (f.end && f.end.page === s.page + 1) ? f.end.top - 2 : pages[s.page + 1].height * 0.6;
          regs.push(R(s.page + 1, 0, e));
        }
      }
      return { kind: 'section2', regions: regs };
    }
    return {
      kind: 'pages',
      regions: pages.slice(0, 2).map(function (pg, i) { return R(i, 0, pg.height); })
    };
  }

  async function readPages(pdf, maxPages, startPage) {
    var pages = [];
    var from = startPage || 1, to = Math.min(pdf.numPages, from + maxPages - 1);
    for (var n = from; n <= to; n++) {
      var page = await pdf.getPage(n);
      var vp = page.getViewport({ scale: 1 });
      var tc = await page.getTextContent();
      var items = tc.items.filter(function (it) { return typeof it.str === 'string'; }).map(function (it) {
        var t = it.transform;
        var pt = vp.convertToViewportPoint(t[4], t[5]);
        return { str: it.str, x: pt[0], y: pt[1], h: Math.hypot(t[2], t[3]) || it.height || 10 };
      });
      pages.push({ pageNum: n, width: vp.width, height: vp.height, lines: groupLines(items) });
    }
    return pages;
  }

  async function renderRegions(pdf, regions, scale, mimeType, maxHeight) {
    var parts = [];
    for (var i = 0; i < regions.length; i++) {
      var r = regions[i];
      var page = await pdf.getPage(r.pageNum);
      var vp = page.getViewport({ scale: scale });
      var cv = document.createElement('canvas');
      cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
      var ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      var y0 = Math.max(0, Math.floor(r.y0 * scale));
      var y1 = Math.min(cv.height, Math.ceil(r.y1 * scale));
      if (y1 - y0 > 4) parts.push({ src: cv, y0: y0, h: y1 - y0 });
    }
    if (!parts.length) return null;

    var GAP = 6;
    var W = Math.max.apply(null, parts.map(function (p) { return p.src.width; }));
    var H = parts.reduce(function (s, p) { return s + p.h; }, 0) + GAP * (parts.length - 1);
    var k = Math.min(1, maxHeight / H);           // 너무 길면 축소
    var out = document.createElement('canvas');
    out.width = Math.round(W * k); out.height = Math.round(H * k);
    var o = out.getContext('2d');
    o.fillStyle = '#fff'; o.fillRect(0, 0, out.width, out.height);
    var y = 0;
    parts.forEach(function (p, i) {
      o.drawImage(p.src, 0, p.y0, p.src.width, p.h, 0, y * k, p.src.width * k, p.h * k);
      y += p.h;
      if (i < parts.length - 1) { o.fillStyle = '#bbb'; o.fillRect(0, y * k, out.width, GAP * k); y += GAP; }
    });
    return out.toDataURL(mimeType, 0.9).split(',')[1];   // Gemini inline_data용(접두어 제거)
  }

  /**
   * @param pdf  pdf.js PDFDocumentProxy
   * @param opts { maxPages=4, startPage=1, rowScale=3, sectionScale=2, pageScale=1.5, maxHeight=2400 }
   * @return { kind, mimeType, data, pageNums, debug } | null
   */
  async function capture(pdf, opts) {
    opts = Object.assign({ maxPages: 4, startPage: 1, rowScale: 3, sectionScale: 2, pageScale: 1.5, maxHeight: 2400 }, opts || {});
    var pages = await readPages(pdf, opts.maxPages, opts.startPage);
    var found = findSections(pages);
    var plan = planRegions(pages, found);
    var scale = { 'pictogram-row': opts.rowScale, section2: opts.sectionScale, pages: opts.pageScale }[plan.kind];
    var mimeType = plan.kind === 'pages' ? 'image/jpeg' : 'image/png';
    var data = await renderRegions(pdf, plan.regions, scale, mimeType, opts.maxHeight);
    if (!data) return null;
    return {
      kind: plan.kind,
      mimeType: mimeType,
      data: data,
      pageNums: plan.regions.map(function (r) { return r.pageNum; }),
      debug: { start: found.start && found.start.text, picto: found.picto && found.picto.text, regions: plan.regions }
    };
  }

  return { capture: capture, groupLines: groupLines, findSections: findSections, planRegions: planRegions };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = MsdsSection2;
