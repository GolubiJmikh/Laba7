import { useEffect, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Banknote,
  Car,
  CheckCircle2,
  Clock3,
  Gauge,
  ListOrdered,
  Play,
  RotateCcw,
  Save,
  Settings,
  TimerReset,
  TrendingUp,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  DEFAULT_SETTINGS,
  averageOccupancy,
  averageQueueWait,
  createInitialState,
  currentOccupancy,
  findOptimalPlaces,
  isValidSettings,
  maintenanceCost,
  netProfit,
  occupiedCount,
  pendingRevenue,
  step,
  trafficModeAt,
  totalCosts,
  type SimState,
  type SimulationSettings,
  type StaticResult,
} from '@/simulation';

const formatRub = (value: number): string =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value) + ' ₽';

const formatNumber = (value: number): string =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(value);

type SettingsForm = {
  [Key in keyof SimulationSettings]: string | boolean;
};

const settingsToForm = (settings: SimulationSettings): SettingsForm => ({
  places: String(settings.places),
  minStay: String(settings.minStay),
  maxStay: String(settings.maxStay),
  creationCost: String(settings.creationCost),
  maintenanceCost: String(settings.maintenanceCost),
  ratePerSecond: String(settings.ratePerSecond),
  maxQueueLength: String(settings.maxQueueLength),
  maxWait: String(settings.maxWait),
  peakEnabled: settings.peakEnabled,
  normalPeriod: String(settings.normalPeriod),
  peakPeriod: String(settings.peakPeriod),
  normalArrivalInterval: String(settings.normalArrivalInterval),
  peakArrivalInterval: String(settings.peakArrivalInterval),
  constantArrivalInterval: String(settings.constantArrivalInterval),
  simulationDuration: String(settings.simulationDuration),
});

const formToSettings = (form: SettingsForm): { settings?: SimulationSettings; error?: string } => {
  const numberValue = (key: keyof SimulationSettings): number => Number(form[key]);
  const settings: SimulationSettings = {
    places: numberValue('places'),
    minStay: numberValue('minStay'),
    maxStay: numberValue('maxStay'),
    creationCost: numberValue('creationCost'),
    maintenanceCost: numberValue('maintenanceCost'),
    ratePerSecond: numberValue('ratePerSecond'),
    maxQueueLength: numberValue('maxQueueLength'),
    maxWait: numberValue('maxWait'),
    peakEnabled: form.peakEnabled === true,
    normalPeriod: numberValue('normalPeriod'),
    peakPeriod: numberValue('peakPeriod'),
    normalArrivalInterval: numberValue('normalArrivalInterval'),
    peakArrivalInterval: numberValue('peakArrivalInterval'),
    constantArrivalInterval: numberValue('constantArrivalInterval'),
    simulationDuration: numberValue('simulationDuration'),
  };

  if (!isValidSettings(settings)) {
    return {
      error: 'Проверьте числа: количество мест и время должны быть положительными целыми, деньги — неотрицательными, а минимум стоянки не больше максимума.',
    };
  }
  return { settings };
};

const settingsFromStoredValue = (value: unknown): SimulationSettings => {
  if (typeof value !== 'object' || value === null) return DEFAULT_SETTINGS;
  const candidate = { ...DEFAULT_SETTINGS, ...(value as Partial<SimulationSettings>) };
  return isValidSettings(candidate) ? candidate : DEFAULT_SETTINGS;
};

function StatCard({
  icon,
  label,
  value,
  accent,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5">
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500">
        <span className={accent}>{icon}</span>
        {label}
      </div>
      <div className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">{value}</div>
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
  min,
  stepValue = 1,
  hint,
}: {
  label: string;
  value: string | boolean;
  onChange: (value: string) => void;
  min: number;
  stepValue?: number;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <input
        type="number"
        min={min}
        step={stepValue}
        value={String(value)}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
      />
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

function App() {
  const [settings, setSettings] = useState<SimulationSettings>(DEFAULT_SETTINGS);
  const [draft, setDraft] = useState<SettingsForm>(() => settingsToForm(DEFAULT_SETTINGS));
  const [state, setState] = useState<SimState>(() => createInitialState(DEFAULT_SETTINGS));
  const [results, setResults] = useState<StaticResult[]>(() => findOptimalPlaces(DEFAULT_SETTINGS));
  const [running, setRunning] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsError, setSettingsError] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const loadSettings = async (): Promise<void> => {
      const { data, error } = await supabase
        .from('parking_settings')
        .select('settings')
        .eq('id', 'default')
        .maybeSingle();

      if (!active) return;
      if (error) {
        setSaveMessage('Не удалось загрузить сохранённые настройки. Используются исходные значения.');
        return;
      }
      if (data?.settings) {
        const loadedSettings = settingsFromStoredValue(data.settings);
        setSettings(loadedSettings);
        setDraft(settingsToForm(loadedSettings));
        setState(createInitialState(loadedSettings));
        setResults(findOptimalPlaces(loadedSettings));
      }
    };
    void loadSettings();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!running || state.finished) return;
    const id = setInterval(() => setState((current) => step(current, settings)), 1000);
    return () => clearInterval(id);
  }, [running, settings, state.finished]);

  const persistSettings = async (nextSettings: SimulationSettings): Promise<boolean> => {
    setSaving(true);
    const { error } = await supabase.from('parking_settings').upsert({
      id: 'default',
      settings: nextSettings,
      updated_at: new Date().toISOString(),
    });
    setSaving(false);
    if (error) {
      setSettingsError('Настройки применены только в этом окне: не удалось сохранить их между запусками.');
      return false;
    }
    return true;
  };

  const startNewSimulation = (nextSettings: SimulationSettings): void => {
    setSettings(nextSettings);
    setState(createInitialState(nextSettings));
    setResults(findOptimalPlaces(nextSettings));
    setRunning(true);
    setSaveMessage('Новая симуляция запущена с выбранными настройками.');
  };

  const applySettings = async (): Promise<void> => {
    const parsed = formToSettings(draft);
    if (!parsed.settings) {
      setSettingsError(parsed.error ?? 'Проверьте настройки.');
      return;
    }
    setSettingsError('');
    const saved = await persistSettings(parsed.settings);
    if (saved) {
      setDraft(settingsToForm(parsed.settings));
      startNewSimulation(parsed.settings);
    }
  };

  const resetSettings = async (): Promise<void> => {
    setDraft(settingsToForm(DEFAULT_SETTINGS));
    setSettingsError('');
    const saved = await persistSettings(DEFAULT_SETTINGS);
    if (saved) startNewSimulation(DEFAULT_SETTINGS);
  };

  const updateDraft = (key: keyof SettingsForm, value: string | boolean): void => {
    setDraft((current) => ({ ...current, [key]: value }));
    setSettingsError('');
    setSaveMessage('');
  };

  const mode = trafficModeAt(state.tick, settings);
  const occupied = occupiedCount(state);
  const currentLoad = currentOccupancy(state);
  const costs = totalCosts(state, settings);
  const pending = pendingRevenue(state, settings);
  const optimal = results.reduce((best, result) => (result.profit > best.profit ? result : best), results[0]);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Car className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold leading-tight">Симуляция парковки</h1>
              <p className="text-sm text-slate-500">Секунда {state.tick} из {settings.simulationDuration}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-3 py-2 text-sm font-medium ${mode === 'peak' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
              {mode === 'peak' ? 'Час пик' : 'Обычный режим'}
            </span>
            <button
              onClick={() => setRunning((value) => !value)}
              className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
            >
              {state.finished ? <Play className="h-4 w-4" /> : <TimerReset className="h-4 w-4" />}
              {state.finished ? 'Запустить заново' : running ? 'Пауза' : 'Продолжить'}
            </button>
            <button
              onClick={() => startNewSimulation(settings)}
              className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" />
              Сбросить счёт
            </button>
            <button
              onClick={() => setSettingsOpen((value) => !value)}
              className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-800 transition hover:bg-emerald-100"
            >
              <Settings className="h-4 w-4" />
              Настройки
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        {settingsOpen && (
          <section className="mb-8 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-900/5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="flex items-center gap-2 font-semibold"><Settings className="h-4 w-4 text-emerald-600" /> Настройки модели</h2>
                <p className="mt-1 text-sm text-slate-500">Изменения применяются при запуске новой симуляции и сохраняются между запусками.</p>
              </div>
              <label className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={draft.peakEnabled === true}
                  onChange={(event) => updateDraft('peakEnabled', event.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
                Включить часы пик
              </label>
            </div>

            <div className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
              <NumberField label="Количество мест" value={draft.places} min={1} onChange={(value) => updateDraft('places', value)} />
              <NumberField label="Минимальная стоянка, с" value={draft.minStay} min={1} onChange={(value) => updateDraft('minStay', value)} />
              <NumberField label="Максимальная стоянка, с" value={draft.maxStay} min={1} onChange={(value) => updateDraft('maxStay', value)} />
              <NumberField label="Тариф за секунду, ₽" value={draft.ratePerSecond} min={0} stepValue={0.01} onChange={(value) => updateDraft('ratePerSecond', value)} />
              <NumberField label="Создание места, ₽" value={draft.creationCost} min={0} stepValue={0.01} onChange={(value) => updateDraft('creationCost', value)} />
              <NumberField label="Содержание места, ₽/с" value={draft.maintenanceCost} min={0} stepValue={0.01} onChange={(value) => updateDraft('maintenanceCost', value)} />
              <NumberField label="Максимальная очередь" value={draft.maxQueueLength} min={0} hint="0 — очередь отключена" onChange={(value) => updateDraft('maxQueueLength', value)} />
              <NumberField label="Максимальное ожидание, с" value={draft.maxWait} min={1} onChange={(value) => updateDraft('maxWait', value)} />
              <NumberField label="Обычный период, с" value={draft.normalPeriod} min={1} onChange={(value) => updateDraft('normalPeriod', value)} />
              <NumberField label="Период часа пик, с" value={draft.peakPeriod} min={1} onChange={(value) => updateDraft('peakPeriod', value)} />
              <NumberField label="Интервал обычного режима, с" value={draft.normalArrivalInterval} min={1} onChange={(value) => updateDraft('normalArrivalInterval', value)} />
              <NumberField label="Интервал часа пик, с" value={draft.peakArrivalInterval} min={1} onChange={(value) => updateDraft('peakArrivalInterval', value)} />
              <NumberField label="Постоянный интервал, с" value={draft.constantArrivalInterval} min={1} hint="Используется без часов пик" onChange={(value) => updateDraft('constantArrivalInterval', value)} />
              <NumberField label="Продолжительность модели, с" value={draft.simulationDuration} min={1} onChange={(value) => updateDraft('simulationDuration', value)} />
            </div>

            {settingsError && (
              <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {settingsError}
              </div>
            )}
            {saveMessage && <p className="mt-4 text-sm text-slate-600">{saveMessage}</p>}
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                onClick={() => void applySettings()}
                disabled={saving}
                className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Сохранение…' : 'Сохранить и запустить'}
              </button>
              <button
                onClick={() => void resetSettings()}
                disabled={saving}
                className="flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
              >
                <RotateCcw className="h-4 w-4" />
                Сбросить к исходным
              </button>
            </div>
          </section>
        )}

        <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <StatCard icon={<Users className="h-4 w-4" />} label="Принято" value={String(state.accepted)} accent="text-emerald-600" />
          <StatCard icon={<CheckCircle2 className="h-4 w-4" />} label="Завершили стоянку" value={String(state.completed)} accent="text-sky-600" />
          <StatCard icon={<ListOrdered className="h-4 w-4" />} label="В очереди" value={String(state.queue.length)} accent="text-amber-600" />
          <StatCard icon={<XCircle className="h-4 w-4" />} label="Отказы при въезде" value={String(state.rejectedAtEntry)} accent="text-rose-600" />
          <StatCard icon={<Wallet className="h-4 w-4" />} label="Полученный доход" value={formatRub(state.revenue)} accent="text-emerald-600" />
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-900/5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold">Парковочные места</h2>
              <span className="text-sm text-slate-500">Занято {occupied} из {state.spots.length}</span>
            </div>
            <ul className="mt-4 grid gap-2">
              {state.spots.map((spot) => (
                <li key={spot.id} className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${spot.occupied ? 'border-rose-200 bg-rose-50' : 'border-emerald-200 bg-emerald-50'}`}>
                  <span className="font-medium">Место {spot.id + 1}</span>
                  {spot.occupied ? (
                    <span className="flex items-center gap-2 text-rose-700">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
                      Занято ещё {spot.secondsLeft} с
                    </span>
                  ) : (
                    <span className="flex items-center gap-2 text-emerald-700">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      Свободно
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm">
              <span className="text-slate-500">Текущая загруженность</span>
              <span className="font-semibold tabular-nums">{currentLoad.toFixed(0)}%</span>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-900/5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 font-semibold"><ListOrdered className="h-4 w-4 text-amber-600" /> Очередь на въезд</h2>
              <span className="text-sm text-slate-500">Максимум: {settings.maxQueueLength}</span>
            </div>
            {settings.maxQueueLength === 0 ? (
              <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Очередь отключена настройками.</div>
            ) : state.queue.length === 0 ? (
              <div className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700">Очередь пуста — следующая свободная машина заедет сразу.</div>
            ) : (
              <ul className="mt-4 grid gap-2">
                {state.queue.map((car, index) => (
                  <li key={car.id} className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
                    <span className="font-medium">Машина {index + 1}</span>
                    <span className="flex items-center gap-2 text-amber-800"><Clock3 className="h-4 w-4" /> ждёт {state.tick - car.queuedAt} с</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-xl bg-slate-50 p-3"><span className="block text-slate-500">Ушли после ожидания</span><strong>{state.leftAfterWait}</strong></div>
              <div className="rounded-xl bg-slate-50 p-3"><span className="block text-slate-500">Максимум в очереди</span><strong>{state.maxQueueLengthReached}</strong></div>
            </div>
          </div>
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-900/5">
            <h2 className="font-semibold">Финансы</h2>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">Доход за завершённые стоянки</dt><dd className="font-medium tabular-nums">{formatRub(state.revenue)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Накоплено, но ещё не оплачено</dt><dd className="font-medium tabular-nums text-amber-700">{formatRub(pending)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Создание мест ({state.spots.length} × {formatRub(settings.creationCost)})</dt><dd className="font-medium tabular-nums">{formatRub(settings.creationCost * state.spots.length)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Содержание ({state.tick} с)</dt><dd className="font-medium tabular-nums">{formatRub(maintenanceCost(state, settings))}</dd></div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base"><dt className="font-semibold">Затраты всего</dt><dd className="font-semibold tabular-nums">{formatRub(costs)}</dd></div>
              <div className="flex justify-between text-base"><dt className="font-semibold">Чистая прибыль</dt><dd className={`font-semibold tabular-nums ${netProfit(state, settings) >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{formatRub(netProfit(state, settings))}</dd></div>
            </dl>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-900/5">
            <div className="flex items-center gap-2"><Gauge className="h-4 w-4 text-amber-600" /><h2 className="font-semibold">Результаты симуляции</h2></div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-slate-50 p-3"><span className="block text-slate-500">Среднее ожидание из очереди</span><strong>{formatNumber(averageQueueWait(state))} с</strong></div>
              <div className="rounded-xl bg-slate-50 p-3"><span className="block text-slate-500">Средняя загруженность</span><strong>{averageOccupancy(state).toFixed(1)}%</strong></div>
              <div className="rounded-xl bg-slate-50 p-3"><span className="block text-slate-500">Осталось в очереди</span><strong>{state.queue.length}</strong></div>
              <div className="rounded-xl bg-slate-50 p-3"><span className="block text-slate-500">Осталось на парковке</span><strong>{occupied}</strong></div>
            </div>
            <div className="mt-4 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${Math.min(100, averageOccupancy(state))}%` }} /></div>
            <p className="mt-2 text-xs text-slate-500">Часы пик: {settings.peakEnabled ? `${settings.normalPeriod} с обычного режима / ${settings.peakPeriod} с часа пик` : 'отключены'}.</p>
          </div>
        </section>

        <section className="mt-8 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-900/5">
          <div className="flex items-center gap-2"><TrendingUp className="h-4 w-4 text-emerald-600" /><h2 className="font-semibold">Результаты сравнения количества мест</h2></div>
          <p className="mt-1 text-sm text-slate-500">Каждый вариант прогоняется на длительность из настроек. Доход учитывает только завершённые стоянки, а незавершённые суммы остаются за скобками.</p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500"><th className="py-2 pr-4 font-medium">Мест</th><th className="py-2 pr-4 font-medium">Принято</th><th className="py-2 pr-4 font-medium">Завершили</th><th className="py-2 pr-4 font-medium">Отказы</th><th className="py-2 pr-4 font-medium">Ушли из очереди</th><th className="py-2 pr-4 font-medium">Загрузка</th><th className="py-2 font-medium">Прибыль</th></tr></thead>
              <tbody className="tabular-nums">
                {results.map((result) => {
                  const isBest = result.places === optimal.places;
                  return <tr key={result.places} className={`border-b border-slate-100 ${isBest ? 'bg-emerald-50 font-medium' : ''}`}>
                    <td className="py-2 pr-4">{result.places}{isBest && <span className="ml-2 rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-medium text-white">оптимум</span>}</td>
                    <td className="py-2 pr-4">{result.accepted}</td>
                    <td className="py-2 pr-4">{result.completed}</td>
                    <td className="py-2 pr-4 text-rose-600">{result.rejectedAtEntry}</td>
                    <td className="py-2 pr-4 text-amber-700">{result.leftAfterWait}</td>
                    <td className="py-2 pr-4">{result.occupancy.toFixed(0)}%</td>
                    <td className="py-2">{formatRub(result.profit)}</td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
          {optimal && <p className="mt-3 text-sm text-slate-500">По текущим настройкам наиболее выгодно содержать <span className="font-semibold text-emerald-700">{optimal.places} мест</span> — около {formatRub(optimal.profit)} прибыли за моделируемый период.</p>}
        </section>

        <div className="mt-6 flex items-center gap-2 text-xs text-slate-500"><Banknote className="h-4 w-4" /> Тариф: {formatRub(settings.ratePerSecond)} за секунду стоянки. Ожидание в очереди не оплачивается.</div>
      </main>
    </div>
  );
}

export default App;
