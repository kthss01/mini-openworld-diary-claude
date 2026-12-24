import { MAP } from './maps.js';

// 배경 꾸러미. 숲은 main.js가 바로 쓰고, 나머지는 고른 것만 불러온다. 새 배경은 여기에 한 줄을 더한다.
// { Land, plant, Props, Critters, Cars, CAR_SPOTS, GAMES_AT, gamesWhere }
const LOAD = {
  async city() {
    const [land, animals, data, car] = await Promise.all([import('./city.js'), import('./city-critters.js'), import('./city-data.js'), import('./car.js')]);
    return { Land: land.CityTerrain, plant: land.plantCity, Props: land.CityProps, Critters: animals.CityCritters, Cars: car.Cars, CAR_SPOTS: data.CAR_SPOTS, GAMES_AT: data.GAMES_AT, gamesWhere: '반 박자 광장에' };
  },
  async town() {
    const [plan, props, animals, data, car] = await Promise.all([import('./town-plan.js'), import('./town.js'), import('./town-critters.js'), import('./town-data.js'), import('./car.js'), import('./town-rooms.js')]);
    return { Land: plan.TownTerrain, plant: props.plantTown, Props: props.TownProps, Critters: animals.TownCritters, Cars: car.Cars, CAR_SPOTS: [...data.CAR_SPOTS, ...plan.PLAN.rides], GAMES_AT: data.GAMES_AT, gamesWhere: '우산각 어린이공원에' };
  },
};
/** 지금 배경의 꾸러미. 숲이면 null */
export const loadWorld = async () => (await LOAD[MAP]?.()) ?? null;
