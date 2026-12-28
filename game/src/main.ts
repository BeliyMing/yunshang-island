import './style.css';
import { App } from './ui/App';

function boot(): void {
  try {
    new App();
  } catch (err) {
    console.error('[yunshang] boot failed', err);
  } finally {
    document.getElementById('boot-fallback')?.remove();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
