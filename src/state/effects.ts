// The session effect runner (PLAN §6.5, §2.7, C6). It turns each engine Effect into one side
// effect, in the order the engine emitted them:
//   persistAttempt → attempts.insert (serialized on the write queue, so a crash loses at most the
//                    problem on screen, §6.7)
//   finishGame     → games.complete (one transaction, queued after every attempt write), plus the
//                    time-up cue when the clock ran out (Sprint and Versus)
//   abandonGame    → games.abandon (user End game or the pause cap)
//   feedback       → haptics and sound: correct and time-up only (A34), gated by the profile
//   scheduleWake   → the single wake-up timer
// It never throws. A failed write is logged as a typed code (§6.13) and never blocks play; the
// play screen waits for `SessionStore.settled()` before opening results.
// Changes here need the `human-reviewed` label.
import type { Effect } from '@/engine/game/types';
import { isAppError, type AppError, type ErrorCode } from '@/errors/codes';
import { log } from '@/platform/log';
import type { SoundClip } from '@/platform/types';
import type { HapticHint } from '@/theme/themes';
import type { CreateEffectRunner, EffectContext, SessionSensory } from './types';

type Cue = 'correct' | 'timeUp';

function codeOf(e: unknown, fallback: ErrorCode): AppError | ErrorCode {
  // The AppError itself, so the diagnostics recorder dedupes it against the adapter that raised it.
  return isAppError(e) ? e : fallback;
}

export const createEffectRunner: CreateEffectRunner = (deps) => {
  const failed = (effect: Effect['type'], fallback: ErrorCode) => (e: unknown) => {
    log('error', codeOf(e, fallback), { effectPersist: effect === 'persistAttempt', effectFinish: effect === 'finishGame' });
  };

  const cue = (sensory: SessionSensory, which: Cue) => {
    const hint: HapticHint = sensory.feedback.haptics[which];
    if (sensory.hapticsOn && hint !== 'none') void deps.haptics.play(hint);
    const wants = which === 'correct' ? sensory.feedback.sound.onCorrect : sensory.feedback.sound.onTimeUp;
    if (sensory.soundOn && wants) {
      const clip: SoundClip = which;
      deps.sound.play(clip, sensory.feedback.sound.volume);
    }
  };

  return (effect: Effect, ctx: EffectContext) => {
    const { start, state } = ctx;
    try {
      switch (effect.type) {
        case 'persistAttempt':
          deps.repos.attempts
            .insert(start.gameId, start.profileId, effect.attempt)
            .catch(failed(effect.type, 'DB_WRITE_FAILED'));
          return;
        case 'finishGame':
          deps.repos.games.complete(start.gameId, effect.summary).catch(failed(effect.type, 'DB_TX_ROLLBACK'));
          // Sprint and Versus finish only when the game clock runs out: that is the time-up cue.
          // Countdown finishes after its 20th problem, whose own time-up already played.
          if (state.config.mode !== 'countdown') cue(start.sensory, 'timeUp');
          return;
        case 'abandonGame':
          deps.repos.games.abandon(start.gameId, effect.reason).catch(failed(effect.type, 'DB_WRITE_FAILED'));
          return;
        case 'feedback':
          // A wrong or skipped answer never makes a sound or a buzz (A34, §2.1).
          if (effect.kind === 'right') cue(start.sensory, 'correct');
          else if (effect.kind === 'timed_out') cue(start.sensory, 'timeUp');
          return;
        case 'scheduleWake':
          deps.scheduleWake(effect.atNow);
          return;
      }
    } catch (e) {
      failed(effect.type, 'ASSERTION_FAILED')(e);
    }
  };
};
