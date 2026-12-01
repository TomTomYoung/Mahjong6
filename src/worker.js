import { choose } from "./cpu.js";
self.onmessage = ({ data }) => {
  const { token, view } = data;
  self.postMessage({ token, action: choose(view) });
};
