// Geometry-led entrances. Native videos keep their existing playback manager.
const cinema = document.querySelector('.material-cinema');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
if (cinema && 'IntersectionObserver' in window) {
  if (!reduced.matches) cinema.classList.add('cinema-ready');
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add(entry.target.matches('.atlas-act') ? 'act-open' : 'is-open');
      observer.unobserve(entry.target);
    }
  }, { threshold: .01, rootMargin: '0px 0px -24px 0px' });
  cinema.querySelectorAll('.atlas-act,.material-chapter-head,.material-bridge').forEach(element => observer.observe(element));
  reduced.addEventListener('change', () => {
    cinema.classList.toggle('cinema-ready', !reduced.matches);
  });
}
