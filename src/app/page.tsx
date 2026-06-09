'use client'

import { Hud } from '../ui/Hud'
import { Inspector } from '../ui/Inspector'
import { SimView } from '../ui/SimView'
import { Telemetry } from '../ui/Telemetry'

export default function HomePage() {
  return (
    <main className="app">
      <section className="stage">
        <SimView />
      </section>
      <aside className="sidebar">
        <Hud />
        <Telemetry />
        <Inspector />
      </aside>
    </main>
  )
}
