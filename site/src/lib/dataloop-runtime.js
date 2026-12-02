/* Added 2026-11-09: full-screen narrated films. */
(() => {
 'use strict';
 // Added 2026-11-09: full-screen narrated films. Independent of the original controller.
 const $ = id => document.getElementById(id);
 const reduced = matchMedia('(prefers-reduced-motion: reduce)');
 // preload="none" keeps first paint light; near the viewport, fetch metadata so seeking works before first play.
 const lazySrc = v => { if (!v.getAttribute('src') && v.dataset.src) { v.preload = 'metadata'; v.src = v.dataset.src; v.load(); } };


 // Full-screen films: muted loop while on screen (captions are burned in); one icon turns sound on or off.
 function createFilm(section) {
  const video = section.querySelector("video");
  const btn = section.querySelector("[data-act=sound]");
  const st = { visible: false, watched: 0, lastTime: 0 };
  video.muted = true; video.loop = true; video.playsInline = true;
  const setClasses = () => {
   section.classList.toggle("is-muted", video.muted);
   section.classList.toggle("is-engaged", !video.muted && !video.paused);
   btn.setAttribute("aria-pressed", String(!video.muted));
   btn.setAttribute("aria-label", video.muted ? "打开声音" : "关闭声音");
  };
  ["play", "pause", "volumechange"].forEach(ev => video.addEventListener(ev, setClasses));
  video.addEventListener("playing", () => section.classList.add("video-ready"));
  video.addEventListener("timeupdate", () => {
   const delta = video.currentTime - st.lastTime;
   if (st.visible && delta > 0 && delta < 1) st.watched += delta;
   st.lastTime = video.currentTime;
   if (st.watched >= 5) section.classList.add("intro-complete");
  });
  const play = () => { lazySrc(video); return video.play().catch(() => {}); };
  function seek(t, andPlay) {
   lazySrc(video);
   const apply = () => { video.currentTime = Math.max(0, t); };
   if (video.readyState >= 1) apply(); else video.addEventListener("loadedmetadata", apply, { once: true });
   if (andPlay) play();
  }
  btn.addEventListener("click", () => { video.muted = !video.muted; if (video.paused) play(); setClasses(); });
  const api = {
   video, seek, section,
   sync() {
    if (!st.visible || document.hidden) { if (!video.paused) video.pause(); return; }
    if (video.paused && !reduced.matches) play();
   }
  };
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { lazySrc(video); o.disconnect(); } }, { rootMargin: "400px 0px" }).observe(section);
  new IntersectionObserver(([e]) => { st.visible = e.isIntersecting && e.intersectionRatio >= .25; api.sync(); }, { threshold: [0, .25] }).observe(section.querySelector(".cine-stage"));
  document.addEventListener("visibilitychange", () => api.sync());
  addEventListener("pagehide", () => video.pause());
  setClasses();
  return api;
 }
 createFilm($("labFilm"));
 createFilm($("datacoreFilm"));

})();
