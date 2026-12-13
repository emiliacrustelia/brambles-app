// Parent Diagnostics screen (PLAN §6.13, A15, A39): a status line, the exact report payload on
// request, "Send a report" (cache file, share sheet, file deleted after, A43) and "Clear
// diagnostics". The route sits under app/parent/, so the parent layout redirects to the gate when
// locked. The app sends nothing itself: the parent picks the mail app and the recipient.
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { currentBuild, currentDevice } from '@/diagnostics/environment';
import { getDiagnostics, type Diagnostics } from '@/diagnostics/recorder';
import { buildReport, reportJson, sendReport } from '@/diagnostics/report';
import { parseUtcMinute, type DiagReport } from '@/diagnostics/schema';
import { en } from '@/i18n/en';
import { log } from '@/platform/log';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/primitives/Button';
import { Screen } from '@/ui/primitives/Screen';
import { Text } from '@/ui/primitives/Text';
import { useLoad } from '../useLoad';
import { useServices } from '../services';

type Phase = 'idle' | 'sending' | 'sent' | 'failed' | 'cleared';

/**
 * "1 December" from a UTC-minute string, in the device's local time so the parent sees today's date (an evening event
 * in New York is still "12 December"). Display only: the report and the stored records stay in UTC and never carry the
 * time zone (§6.13).
 */
export function sinceLabel(firstSeen: string): string {
  const d = new Date(parseUtcMinute(firstSeen));
  return `${d.getDate()} ${en.diagnostics.months[d.getMonth()]}`;
}

export function statusLine(report: DiagReport): string {
  if (report.events.length === 0) return en.diagnostics.statusNone;
  const count = report.events.reduce((n, e) => n + e.count, 0);
  const first = report.events.reduce((m, e) => (e.firstSeen < m ? e.firstSeen : m), report.events[0].firstSeen);
  return en.diagnostics.status(count, sinceLabel(first));
}

export function DiagnosticsScreen({ diagnostics }: { diagnostics?: Diagnostics | null }) {
  const t = useTheme();
  const { platform, wallClock } = useServices();
  const diag = diagnostics === undefined ? getDiagnostics() : diagnostics;
  const { data: report, reload } = useLoad(async () =>
    diag ? buildReport(diag, wallClock.now(), currentBuild(), currentDevice()) : null,
  );
  const payload = report ? reportJson(report) : '';
  const [showDetails, setShowDetails] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');

  async function send() {
    if (phase === 'sending') return;
    setPhase('sending');
    try {
      // The text on screen is the text that is shared.
      await sendReport(platform.share, payload, wallClock.now(), en.diagnostics.shareTitle);
      setPhase('sent');
    } catch {
      log('error', 'EXPORT_WRITE_FAILED');
      setPhase('failed');
    }
  }

  async function clear() {
    await diag?.log.clear();
    setShowDetails(false);
    reload();
    setPhase('cleared');
  }

  return (
    <Screen plain scroll>
      <Text variant="title" accessibilityRole="header">
        {en.diagnostics.title}
      </Text>
      <Text tone="textMuted">{en.diagnostics.explain}</Text>
      <Text testID="diagnostics-status" accessibilityLiveRegion="polite">
        {report ? statusLine(report) : en.diagnostics.statusNone}
      </Text>
      <Button
        label={showDetails ? en.diagnostics.hideDetails : en.diagnostics.viewDetails}
        onPress={() => setShowDetails((v) => !v)}
      />
      {showDetails ? (
        <View style={{ gap: t.spacing.sm }}>
          {report?.events.map((e) => (
            <Text key={e.fingerprint} testID="diagnostics-event">
              {en.diagnostics.eventLine(en.diagnostics.codeWords[e.code], e.count, sinceLabel(e.lastSeen))}
            </Text>
          ))}
          <Text tone="textMuted">{en.diagnostics.detailsNote}</Text>
          <Text testID="diagnostics-payload" selectable style={{ fontFamily: t.typography.fonts.body }}>
            {payload}
          </Text>
        </View>
      ) : null}
      <Text tone="textMuted">{en.diagnostics.sendNote}</Text>
      <Button label={en.diagnostics.send} variant="primary" disabled={phase === 'sending' || report === null} onPress={() => void send()} />
      {phase === 'sending' ? (
        <Text testID="diagnostics-sending" accessibilityLiveRegion="polite">
          {en.diagnostics.sending}
        </Text>
      ) : null}
      {phase === 'sent' ? <Text testID="diagnostics-sent">{en.diagnostics.sent}</Text> : null}
      {phase === 'failed' ? <Text testID="diagnostics-failed">{en.diagnostics.sendFailed}</Text> : null}
      <Button label={en.diagnostics.clear} onPress={() => void clear()} />
      {phase === 'cleared' ? <Text testID="diagnostics-cleared">{en.diagnostics.cleared}</Text> : null}
      <Button
        label={en.diagnostics.back}
        variant="quiet"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/parent'))}
      />
    </Screen>
  );
}
