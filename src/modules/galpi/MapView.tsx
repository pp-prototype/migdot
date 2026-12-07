import { useEffect, useMemo, useRef, useState } from 'react'
import type { Clusterer, KakaoMap, KakaoMaps, MapApi, Overlay } from './kakao'
import { KIND_ICON } from './kind-icons'
import { KIND_LABEL, type Kind } from './model'
import styles from './galpi.module.css'

export type Pin = { id: string; name: string; kind: Kind; lat: number; lng: number; ghost?: boolean; order?: number }


const DEFAULT_CENTER = { lat: 35.1595, lng: 126.8526 } // 광주

/* Zoomed out (level 6 and up), nearby saved pins fold into a quiet ink disc with the count; a click zooms in. */
const clusterStyle = (size: number) => ({
  width: `${size}px`, height: `${size}px`, lineHeight: `${size - 4}px`, borderRadius: '50%', textAlign: 'center',
  background: '#1f1b16', color: '#fff', border: '2px solid #fff', fontSize: '13px', fontWeight: '500',
  fontFamily: 'Pretendard Variable, Pretendard, sans-serif', fontVariantNumeric: 'tabular-nums', boxShadow: '0 2px 6px rgba(0,0,0,.2)',
})
const CLUSTER = { minLevel: 6, gridSize: 64, averageCenter: true, calculator: [10, 30], styles: [clusterStyle(36), clusterStyle(44), clusterStyle(52)] }

type Props = {
  maps: KakaoMaps | null | undefined
  pins: Pin[]
  selectedId: string | null
  onSelect: (id: string) => void
  /** Changes when the set of pins should be refitted (filter changes), not on every reload. */
  fitKey: string
  /** Points joined in order by the course line. */
  route?: { lat: number; lng: number }[]
  /** Fold saved pins into count clusters when zoomed out (default). Course maps turn it off. */
  cluster?: boolean
  apiRef?: { current: MapApi | null }
}

export default function MapView(props: Props) {
  if (props.maps === undefined) return <div className={styles.mapBox}><p className={styles.mapNote} role="status">지도를 불러오는 중…</p></div>
  if (props.maps === null) return <FallbackMap {...props} />
  return <KakaoMapView {...props} maps={props.maps} />
}

function pinElement(pin: Pin, selected: boolean, onSelect: (id: string) => void) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = [styles.pin, selected ? styles.pinSelected : '', pin.ghost ? styles.pinGhost : ''].filter(Boolean).join(' ')
  const icon = document.createElement('img')
  icon.src = KIND_ICON[pin.kind]
  icon.alt = ''
  icon.draggable = false
  button.append(icon)
  if (pin.order) {
    const badge = document.createElement('span')
    badge.className = styles.pinOrder
    badge.textContent = String(pin.order)
    button.append(badge)
  }
  button.title = pin.name
  button.setAttribute('aria-label', `${pin.name} · ${KIND_LABEL[pin.kind]}`)
  button.addEventListener('click', event => { event.stopPropagation(); onSelect(pin.id) })
  return button
}

function KakaoMapView({ maps, pins, selectedId, onSelect, fitKey, apiRef, route, cluster = true }: Props & { maps: KakaoMaps }) {
  const box = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<KakaoMap | null>(null)
  const [clusterer, setClusterer] = useState<Clusterer | null>(null)
  const select = useRef(onSelect)
  useEffect(() => { select.current = onSelect }, [onSelect])

  useEffect(() => {
    if (!box.current) return
    const created = new maps.Map(box.current, { center: new maps.LatLng(DEFAULT_CENTER.lat, DEFAULT_CENTER.lng), level: 8 })
    created.addControl(new maps.ZoomControl(), maps.ControlPosition.RIGHT)
    setMap(created)
    setClusterer(new maps.MarkerClusterer({ map: created, ...CLUSTER }))
    const observer = new ResizeObserver(() => created.relayout())
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [maps])

  useEffect(() => {
    if (!apiRef) return
    apiRef.current = { center: () => { const c = map?.getCenter(); return c ? { lat: c.getLat(), lng: c.getLng() } : null } }
    return () => { apiRef.current = null }
  }, [apiRef, map])

  useEffect(() => {
    if (!map || !clusterer) return
    const clustered: Overlay[] = [], direct: Overlay[] = []
    for (const pin of pins) {
      const selected = pin.id === selectedId
      const overlay = new maps.CustomOverlay({ position: new maps.LatLng(pin.lat, pin.lng), content: pinElement(pin, selected, id => select.current(id)), yAnchor: 1, clickable: true, zIndex: selected ? 10 : pin.ghost ? 5 : 1 })
      // The chosen pin and search results always stay visible; saved pins may fold into clusters.
      if (selected || pin.ghost || !cluster) { overlay.setMap(map); direct.push(overlay) } else clustered.push(overlay)
    }
    clusterer.addMarkers(clustered)
    return () => { clusterer.clear(); direct.forEach(overlay => overlay.setMap(null)) }
  }, [maps, map, clusterer, pins, selectedId, cluster])

  // The course line, in the ribbon red, under the pins.
  const routeKey = route?.map(point => `${point.lat},${point.lng}`).join('|') ?? ''
  useEffect(() => {
    if (!map || !routeKey) return
    const path = routeKey.split('|').map(point => { const [lat, lng] = point.split(',').map(Number); return new maps.LatLng(lat, lng) })
    if (path.length < 2) return
    const line = new maps.Polyline({ path, strokeWeight: 4, strokeColor: '#b8392a', strokeOpacity: 0.8, strokeStyle: 'solid', zIndex: 0 })
    line.setMap(map)
    return () => line.setMap(null)
  }, [maps, map, routeKey])

  // Refit when the filtered set changes; keep the view while editing.
  const pinsRef = useRef(pins)
  useEffect(() => { pinsRef.current = pins }, [pins])
  useEffect(() => {
    if (!map) return
    const current = pinsRef.current
    if (!current.length) return
    if (current.length === 1) {
      map.setCenter(new maps.LatLng(current[0].lat, current[0].lng))
      map.setLevel(Math.min(map.getLevel(), 5))
      return
    }
    const bounds = new maps.LatLngBounds()
    for (const pin of current) bounds.extend(new maps.LatLng(pin.lat, pin.lng))
    map.setBounds(bounds, 40, 40, 40, 40)
  }, [maps, map, fitKey])

  // Bring the selected pin into view.
  useEffect(() => {
    if (!map || !selectedId) return
    const pin = pinsRef.current.find(item => item.id === selectedId)
    if (pin) map.panTo(new maps.LatLng(pin.lat, pin.lng))
  }, [maps, map, selectedId])

  return <div className={styles.mapBox}><div ref={box} className={styles.mapCanvas} role="region" aria-label="갈피 지도" /></div>
}

/** Without the Kakao SDK the pins still show where things are, on a plain plot. */
function FallbackMap({ pins, selectedId, onSelect, route }: Props) {
  const frame = useMemo(() => {
    if (!pins.length) return null
    const lats = pins.map(pin => pin.lat), lngs = pins.map(pin => pin.lng)
    const pad = 0.02
    const minLat = Math.min(...lats) - pad, maxLat = Math.max(...lats) + pad
    const minLng = Math.min(...lngs) - pad, maxLng = Math.max(...lngs) + pad
    return { x: (lng: number) => ((lng - minLng) / (maxLng - minLng)) * 100, y: (lat: number) => ((maxLat - lat) / (maxLat - minLat)) * 100 }
  }, [pins])
  return <div className={styles.mapBox}>
    <div className={styles.fallback} role="region" aria-label="갈피 위치 (간이 지도)">
      {frame && route && route.length > 1 && <svg className={styles.fallbackRoute} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polyline points={route.map(point => `${frame.x(point.lng)},${frame.y(point.lat)}`).join(' ')} />
      </svg>}
      {frame && pins.map(pin => <button key={pin.id} type="button" title={pin.name} aria-label={`${pin.name} · ${KIND_LABEL[pin.kind]}`}
        className={[styles.pin, pin.id === selectedId ? styles.pinSelected : '', pin.ghost ? styles.pinGhost : ''].filter(Boolean).join(' ')}
        style={{ left: `${frame.x(pin.lng)}%`, top: `${frame.y(pin.lat)}%` }} onClick={() => onSelect(pin.id)}><img src={KIND_ICON[pin.kind]} alt="" draggable={false} />{pin.order && <span className={styles.pinOrder}>{pin.order}</span>}</button>)}
    </div>
    <p className={styles.mapNote}>카카오 지도를 불러오지 못해 간이 지도로 보여드려요 · 지도 키와 접속 주소(migdot.test 또는 배포 주소)를 확인해 주세요</p>
  </div>
}
