import './styles.css';
import { mountApp } from './ui/app';

const appEl = document.getElementById('app');
if (appEl) {
  mountApp(appEl);
}
