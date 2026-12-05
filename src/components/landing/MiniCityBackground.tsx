import { CityModel } from './CityModel'

export function MiniCityBackground({ rebuilding }: { rebuilding: boolean }) {
  return <CityModel rebuilding={rebuilding} />
}
