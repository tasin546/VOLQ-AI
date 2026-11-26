import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/outfit';
import App from './App';
import './styles/index.css';

const rootElement = document.getElementById('root')!;
const hasPrerenderedDom = rootElement.hasChildNodes();

const tree = (
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if (hasPrerenderedDom) {
  ReactDOM.hydrateRoot(rootElement, tree);
} else {
  ReactDOM.createRoot(rootElement).render(tree);
}
