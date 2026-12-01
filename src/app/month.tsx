import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { MonthScreen } from '@/components/MonthScreen';
import { PlusSheet } from '@/components/PlusSheet';
import { plusPitch } from '@/components/plusPitch';
import { useAuth } from '@/lib/auth';
import { liteOf } from '@/components/goals/bits';
import { arrivals, splitOf } from '@/lib/goals';
import { useHome } from '@/lib/home';
import { goalIcon3D } from '@/lib/icons3d';
import { monthYear } from '@/lib/setup/plan';
import { t } from '@/lib/i18n';
import { useMonth } from '@/lib/month';

// Your saving plan — where this month's money goes: saving first, then bills, then everyday spending.
// Changing amounts is Plus; adding a bill stays free.
export default function YourMonth() {
  return <PlanScreen />;
}

/** Opens Kip's bill guess sheet (not a bill name, so a bill called "guess" can't clash). */
export const GUESS = '\u0000guess';

/** The plan: saving first, then bills, then everyday spending. As a tab (back=false) and as /month with ?add, ?subs, ?edit, ?guess. */
export function PlanScreen({ back = true }: { back?: boolean }) {
  const { month, loading, error, save } = useMonth();
  const { add, edit: editName, subs, guess } = useLocalSearchParams<{ add?: string; edit?: string; subs?: string; guess?: string }>();
  const edit = guess ? GUESS : editName;
  const { spent, goals } = useHome(month);
  const { profile } = useAuth();
  const [locked, setLocked] = useState<null | 'customize'>(null);
  const isPlus = profile ? profile.plan !== 'free' : false;
  const goal = month?.goal.title ?? t('your goal');
  const funLeft = Math.max(0, (month?.spend.find((x) => x.key === 'fun')?.amount ?? 0) - (spent.byCat.fun ?? 0));
  // The saving cards' progress: what the goal(s) and the safety net have so far, and when a single goal arrives.
  const targets = goals.filter((g) => g.kind !== 'monthly');
  const when =
    month && goals.length === 1 && targets.length === 1
      ? (arrivals(goals.map(liteOf), splitOf(month, goals.map(liteOf)), month.payday ?? null).get(goals[0].id) ?? null)
      : null;
  const progress = {
    goalSaved: goals.reduce((a, g) => a + g.saved, 0),
    goalTarget: targets.length === goals.length ? targets.reduce((a, g) => a + g.target, 0) : 0,
    goalWhen: when ? monthYear(when) : null,
    goalIcon: goalIcon3D(goals[0]?.goalType ?? null),
    goalPhoto: goals[0]?.photo ?? null,
    goalPhotoKey: goals[0]?.photoKey ?? null,
    safetySaved: profile?.safety_saved ?? 0,
  };
  const pitch = plusPitch(month, goal.split(' ')[0] === 'Safety' ? t('your safety net') : goal.replace(/ trip$/i, ''), funLeft);
  return (
    <>
      <MonthScreen
        month={month}
        loading={loading}
        error={error}
        save={save}
        spent={spent.byCat}
        isPlus={isPlus}
        onLocked={setLocked}
        openAdd={add === '1'}
        openSubs={subs === '1'}
        openEdit={edit}
        back={back}
        progress={progress}
        key={edit ?? 'month'}
      />
      {locked && (
        <PlusSheet open onClose={() => setLocked(null)} onUnlocked={() => setLocked(null)} title={pitch[locked].title} sub={pitch[locked].sub}>
          {pitch[locked].body}
        </PlusSheet>
      )}
    </>
  );
}
