// Native diagnostics reader (PLAN §6.13, C8 v3). The local diagnostics module in `modules/`
// arrives with Increment 3 (inc3-04); until then this adapter reports nothing, which the startup
// read treats like a disabled feature flag. Changes here need the `human-reviewed` label.
import type { DiagnosticsReaderAdapter } from './types';

export const noopDiagnosticsReader: DiagnosticsReaderAdapter = {
  async readNextLaunch() {
    return null;
  },
};
