import { RouteStub, StubLinks } from '@/ui/RouteStub';

// Every stub route, with sample params, so a smoke test can open each one in the dev build.
export const STUB_HREFS = [
  '/welcome',
  '/gate',
  '/child/1',
  '/child/1/themes',
  '/child/1/progress',
  '/child/1/progress/facts?op=mul',
  '/child/1/results/1',
  '/play/1',
  '/parent',
  '/parent/setup/1',
  '/parent/profiles',
  '/parent/profiles/new',
  '/parent/profiles/1',
  '/parent/settings',
  '/parent/data',
  '/parent/privacy',
] as const;

export default function ProfilePicker() {
  return (
    <RouteStub route="/">
      <StubLinks hrefs={STUB_HREFS} />
    </RouteStub>
  );
}
