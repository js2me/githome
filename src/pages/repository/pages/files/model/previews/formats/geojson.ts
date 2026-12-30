import { bounded, checkTree, invalid, object, string } from './common';

type Point = [number, number];
type Shape = { type: 'line' | 'area' | 'point'; paths: Point[][] };

function group(value: unknown): unknown[] {
  if (!Array.isArray(value) || !value.length) invalid();
  return value;
}

const real = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const fixed = (n: number) => Number(n.toFixed(2));

export function parseGeoJson(text: string) {
  bounded(text.length, 2 * 1024 * 1024);
  const root = object(JSON.parse(text)) ?? invalid();
  checkTree(root);
  if (root.crs) invalid();
  const data =
    root.type === 'FeatureCollection' ? group(root.features) : [root];
  bounded(data.length, 500);
  const points: Point[] = [];
  function point(value: unknown): Point {
    const [lon, lat] = group(value);
    if (!real(lon) || !real(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 90)
      invalid();
    bounded(points.length + 1, 25000);
    const p: Point = [lon, lat];
    points.push(p);
    return p;
  }
  const line = (value: unknown) => {
    const data = group(value);
    if (data.length < 2) invalid();
    return data.map(point);
  };
  function polygon(value: unknown): Shape {
    const paths = group(value).map(line);
    for (const ring of paths) {
      if (
        ring.length < 4 ||
        ring[0][0] !== ring.at(-1)?.[0] ||
        ring[0][1] !== ring.at(-1)?.[1]
      )
        invalid();
    }
    return { type: 'area', paths };
  }
  function shapes(value: unknown): Shape[] {
    const geometry = object(value) ?? invalid();
    const coordinates = geometry.coordinates;
    switch (geometry.type) {
      case 'GeometryCollection':
        return group(geometry.geometries).flatMap(shapes);
      case 'Point':
        return [{ type: 'point', paths: [[point(coordinates)]] }];
      case 'MultiPoint':
        return [{ type: 'point', paths: [group(coordinates).map(point)] }];
      case 'LineString':
        return [{ type: 'line', paths: [line(coordinates)] }];
      case 'MultiLineString':
        return [{ type: 'line', paths: group(coordinates).map(line) }];
      case 'Polygon':
        return [polygon(coordinates)];
      case 'MultiPolygon':
        return group(coordinates).map(polygon);
      default:
        return invalid();
    }
  }
  const features = data.map((item, index) => {
    const feature = object(item) ?? invalid();
    const geometry =
      object(feature.type === 'Feature' ? feature.geometry : feature) ??
      invalid();
    const properties = Object.entries(object(feature.properties) ?? {}).map(
      ([key, value]) => [
        key,
        typeof value === 'string' ? value : JSON.stringify(value),
      ],
    );
    const name =
      string(object(feature.properties)?.name) ||
      string(object(feature.properties)?.title) ||
      string(feature.id) ||
      `${geometry.type} ${index + 1}`;
    return { name, properties, shapes: shapes(geometry) };
  });
  let west = 180,
    east = -180,
    south = 90,
    north = -90;
  for (const [lon, lat] of points) {
    west = Math.min(west, lon);
    east = Math.max(east, lon);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  // Local equirectangular projection with a standard parallel at the centre.
  // Keep nearby features straddling the date line next to each other.
  const wrap =
    east - west > 180 &&
    points.every(([lon]) => Math.abs(lon) > 90) &&
    east - west < 360;
  const x = (lon: number) => (wrap && lon < 0 ? lon + 360 : lon);
  let left = 360,
    right = -180;
  for (const [lon] of points) {
    left = Math.min(left, x(lon));
    right = Math.max(right, x(lon));
  }
  const centre = (north + south) / 2;
  const aspect = Math.max(0.01, Math.cos((centre * Math.PI) / 180));
  const scale = Math.min(
    752 / ((right - left) * aspect || 1e-6),
    372 / (north - south || 1e-6),
  );
  const project = ([lon, lat]: Point) =>
    `${fixed(400 + (x(lon) - (left + right) / 2) * aspect * scale)} ${fixed(210 - (lat - centre) * scale)}`;
  return {
    type: 'geojson' as const,
    south,
    north,
    west: wrap ? left : west,
    east: wrap ? right - 360 : east,
    features: features.map(({ name, properties, shapes }) => ({
      name,
      properties,
      paths: shapes.map(({ type, paths }) => ({
        type,
        d: paths
          .map((line) =>
            type === 'point'
              ? line
                  .map(
                    (p) => `M${project(p)}m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0z`,
                  )
                  .join('')
              : `M${line.map(project).join('L')}${type === 'area' ? 'Z' : ''}`,
          )
          .join(''),
      })),
    })),
  };
}
export type GeoDocument = ReturnType<typeof parseGeoJson>;
