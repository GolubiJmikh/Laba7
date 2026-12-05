export const INITIAL_PLACES = 3;

export interface SimulationSettings {
  places: number;
  minStay: number;
  maxStay: number;
  creationCost: number;
  maintenanceCost: number;
  ratePerSecond: number;
  maxQueueLength: number;
  maxWait: number;
  peakEnabled: boolean;
  normalPeriod: number;
  peakPeriod: number;
  normalArrivalInterval: number;
  peakArrivalInterval: number;
  constantArrivalInterval: number;
  simulationDuration: number;
}

export const DEFAULT_SETTINGS: SimulationSettings = {
  places: INITIAL_PLACES,
  minStay: 5,
  maxStay: 10,
  creationCost: 100,
  maintenanceCost: 20,
  ratePerSecond: 40,
  maxQueueLength: 5,
  maxWait: 10,
  peakEnabled: true,
  normalPeriod: 60,
  peakPeriod: 30,
  normalArrivalInterval: 3,
  peakArrivalInterval: 1,
  constantArrivalInterval: 3,
  simulationDuration: 900,
};

export type TrafficMode = 'normal' | 'peak';

export interface Spot {
  id: number;
  occupied: boolean;
  secondsLeft: number;
  elapsedSeconds: number;
  plannedStaySeconds: number;
}

export interface QueuedCar {
  id: number;
  queuedAt: number;
}

export interface SimState {
  tick: number;
  nextSpotId: number;
  nextCarId: number;
  nextArrivalAt: number;
  spots: Spot[];
  queue: QueuedCar[];
  accepted: number;
  completed: number;
  rejectedAtEntry: number;
  leftAfterWait: number;
  revenue: number;
  occupiedSum: number;
  totalQueueWait: number;
  queuedAdmissions: number;
  maxQueueLengthReached: number;
  finished: boolean;
}

export interface StaticResult {
  places: number;
  accepted: number;
  completed: number;
  rejectedAtEntry: number;
  leftAfterWait: number;
  occupancy: number;
  profit: number;
}

export const isValidSettings = (settings: SimulationSettings): boolean =>
  Number.isInteger(settings.places) && settings.places > 0 &&
  Number.isInteger(settings.minStay) && settings.minStay > 0 &&
  Number.isInteger(settings.maxStay) && settings.maxStay > 0 &&
  settings.minStay <= settings.maxStay &&
  Number.isFinite(settings.creationCost) && settings.creationCost >= 0 &&
  Number.isFinite(settings.maintenanceCost) && settings.maintenanceCost >= 0 &&
  Number.isFinite(settings.ratePerSecond) && settings.ratePerSecond >= 0 &&
  Number.isInteger(settings.maxQueueLength) && settings.maxQueueLength >= 0 &&
  Number.isInteger(settings.maxWait) && settings.maxWait > 0 &&
  Number.isInteger(settings.normalPeriod) && settings.normalPeriod > 0 &&
  Number.isInteger(settings.peakPeriod) && settings.peakPeriod > 0 &&
  Number.isInteger(settings.normalArrivalInterval) && settings.normalArrivalInterval > 0 &&
  Number.isInteger(settings.peakArrivalInterval) && settings.peakArrivalInterval > 0 &&
  Number.isInteger(settings.constantArrivalInterval) && settings.constantArrivalInterval > 0 &&
  Number.isInteger(settings.simulationDuration) && settings.simulationDuration > 0;

export const randomStaySeconds = (settings: SimulationSettings): number =>
  settings.minStay + Math.floor(Math.random() * (settings.maxStay - settings.minStay + 1));

export const trafficModeAt = (tick: number, settings: SimulationSettings): TrafficMode => {
  if (!settings.peakEnabled) return 'normal';
  const cycle = settings.normalPeriod + settings.peakPeriod;
  return tick % cycle < settings.normalPeriod ? 'normal' : 'peak';
};

const arrivalIntervalFor = (mode: TrafficMode, settings: SimulationSettings): number => {
  if (!settings.peakEnabled) return settings.constantArrivalInterval;
  return mode === 'peak' ? settings.peakArrivalInterval : settings.normalArrivalInterval;
};

const createSpot = (id: number, settings: SimulationSettings): Spot => {
  const plannedStaySeconds = randomStaySeconds(settings);
  return {
    id,
    occupied: true,
    secondsLeft: plannedStaySeconds,
    elapsedSeconds: 0,
    plannedStaySeconds,
  };
};

const emptySpot = (id: number): Spot => ({
  id,
  occupied: false,
  secondsLeft: 0,
  elapsedSeconds: 0,
  plannedStaySeconds: 0,
});

const emptyState = (settings: SimulationSettings): SimState => ({
  tick: 0,
  nextSpotId: settings.places,
  nextCarId: 1,
  nextArrivalAt: arrivalIntervalFor(trafficModeAt(0, settings), settings),
  spots: Array.from({ length: settings.places }, (_, id) => emptySpot(id)),
  queue: [],
  accepted: 0,
  completed: 0,
  rejectedAtEntry: 0,
  leftAfterWait: 0,
  revenue: 0,
  occupiedSum: 0,
  totalQueueWait: 0,
  queuedAdmissions: 0,
  maxQueueLengthReached: 0,
  finished: false,
});

const parkCar = (spots: Spot[], settings: SimulationSettings): Spot[] => {
  const freeIndex = spots.findIndex((spot) => !spot.occupied);
  if (freeIndex === -1) return spots;
  const nextSpots = [...spots];
  nextSpots[freeIndex] = createSpot(nextSpots[freeIndex].id, settings);
  return nextSpots;
};

export const createInitialState = (settings: SimulationSettings = DEFAULT_SETTINGS): SimState => {
  const state = emptyState(settings);
  return {
    ...state,
    spots: parkCar(state.spots, settings),
    accepted: 1,
    nextCarId: 2,
  };
};

export const occupiedCount = (state: SimState): number =>
  state.spots.reduce((count, spot) => count + (spot.occupied ? 1 : 0), 0);

export const currentOccupancy = (state: SimState): number =>
  state.spots.length === 0 ? 0 : (occupiedCount(state) / state.spots.length) * 100;

export const averageOccupancy = (state: SimState): number =>
  state.tick === 0 || state.spots.length === 0
    ? currentOccupancy(state)
    : (state.occupiedSum / state.tick / state.spots.length) * 100;

export const averageQueueWait = (state: SimState): number =>
  state.queuedAdmissions === 0 ? 0 : state.totalQueueWait / state.queuedAdmissions;

export const pendingRevenue = (state: SimState, settings: SimulationSettings): number =>
  state.spots.reduce(
    (sum, spot) => sum + (spot.occupied ? spot.elapsedSeconds * settings.ratePerSecond : 0),
    0,
  );

export const maintenanceCost = (state: SimState, settings: SimulationSettings): number =>
  settings.maintenanceCost * state.spots.length * state.tick;

export const totalCosts = (state: SimState, settings: SimulationSettings): number =>
  settings.creationCost * state.spots.length + maintenanceCost(state, settings);

export const netProfit = (state: SimState, settings: SimulationSettings): number =>
  state.revenue - totalCosts(state, settings);

export const step = (state: SimState, settings: SimulationSettings): SimState => {
  if (state.finished) return state;

  const tick = state.tick + 1;
  let completed = state.completed;
  let revenue = state.revenue;
  let spots = state.spots.map((spot) => {
    if (!spot.occupied) return spot;
    if (spot.secondsLeft <= 1) {
      completed += 1;
      revenue += (spot.elapsedSeconds + 1) * settings.ratePerSecond;
      return emptySpot(spot.id);
    }
    return {
      ...spot,
      secondsLeft: spot.secondsLeft - 1,
      elapsedSeconds: spot.elapsedSeconds + 1,
    };
  });

  let queue = state.queue.map((car) => ({ ...car }));
  let accepted = state.accepted;
  let totalQueueWait = state.totalQueueWait;
  let queuedAdmissions = state.queuedAdmissions;

  while (queue.length > 0 && spots.some((spot) => !spot.occupied)) {
    const car = queue.shift()!;
    const waited = tick - car.queuedAt;
    spots = parkCar(spots, settings);
    accepted += 1;
    queuedAdmissions += 1;
    totalQueueWait += waited;
  }

  let leftAfterWait = state.leftAfterWait;
  const waitingQueue = queue.filter((car) => tick - car.queuedAt < settings.maxWait);
  leftAfterWait += queue.length - waitingQueue.length;
  queue = waitingQueue;

  let rejectedAtEntry = state.rejectedAtEntry;
  let nextCarId = state.nextCarId;
  let nextArrivalAt = state.nextArrivalAt;

  if (tick >= state.nextArrivalAt) {
    const arrivalMode = trafficModeAt(tick, settings);
    nextArrivalAt = tick + arrivalIntervalFor(arrivalMode, settings);
    nextCarId += 1;

    if (spots.some((spot) => !spot.occupied)) {
      spots = parkCar(spots, settings);
      accepted += 1;
    } else if (settings.maxQueueLength > 0 && queue.length < settings.maxQueueLength) {
      queue = [...queue, { id: nextCarId - 1, queuedAt: tick }];
    } else {
      rejectedAtEntry += 1;
    }
  }

  const occupied = spots.filter((spot) => spot.occupied).length;
  return {
    ...state,
    tick,
    nextCarId,
    nextArrivalAt,
    spots,
    queue,
    accepted,
    completed,
    rejectedAtEntry,
    leftAfterWait,
    revenue,
    occupiedSum: state.occupiedSum + occupied,
    totalQueueWait,
    queuedAdmissions,
    maxQueueLengthReached: Math.max(state.maxQueueLengthReached, queue.length),
    finished: tick >= settings.simulationDuration,
  };
};

const simulateStatic = (
  places: number,
  settings: SimulationSettings,
  ticks: number,
): StaticResult => {
  const simulationSettings = { ...settings, places, simulationDuration: ticks };
  let state = createInitialState(simulationSettings);
  while (!state.finished) state = step(state, simulationSettings);
  return {
    places,
    accepted: state.accepted,
    completed: state.completed,
    rejectedAtEntry: state.rejectedAtEntry,
    leftAfterWait: state.leftAfterWait,
    occupancy: averageOccupancy(state),
    profit: state.revenue - totalCosts(state, simulationSettings),
  };
};

export const findOptimalPlaces = (
  settings: SimulationSettings,
  maxPlaces = Math.max(14, settings.places),
  runs = 3,
): StaticResult[] => {
  const results: StaticResult[] = [];
  for (let places = 1; places <= maxPlaces; places += 1) {
    let accepted = 0;
    let completed = 0;
    let rejectedAtEntry = 0;
    let leftAfterWait = 0;
    let occupancy = 0;
    let profit = 0;
    for (let run = 0; run < runs; run += 1) {
      const result = simulateStatic(places, settings, settings.simulationDuration);
      accepted += result.accepted;
      completed += result.completed;
      rejectedAtEntry += result.rejectedAtEntry;
      leftAfterWait += result.leftAfterWait;
      occupancy += result.occupancy;
      profit += result.profit;
    }
    results.push({
      places,
      accepted: Math.round(accepted / runs),
      completed: Math.round(completed / runs),
      rejectedAtEntry: Math.round(rejectedAtEntry / runs),
      leftAfterWait: Math.round(leftAfterWait / runs),
      occupancy: occupancy / runs,
      profit: profit / runs,
    });
  }
  return results;
};
