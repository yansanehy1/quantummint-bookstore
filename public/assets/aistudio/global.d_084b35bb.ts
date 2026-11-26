// MathJax is loaded from a CDN in index.html; this types the parts we use.
interface Window {
  MathJax?: {
    startup?: { promise: Promise<unknown> };
    typesetPromise?: (elements?: HTMLElement[]) => Promise<void>;
    typesetClear?: (elements?: HTMLElement[]) => void;
  };
}
