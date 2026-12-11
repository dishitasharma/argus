import { useState } from 'react'
import Sidebar from './Sidebar'
import TopHeader from './TopHeader'
import PlaceholderPage from './PlaceholderPage'
import OverviewPage from '../features/overview/OverviewPage'

function AppShell() {
  const [activeSection, setActiveSection] = useState('Overview')

  return (
    <div className="app-shell">
      <Sidebar activeSection={activeSection} onNavigate={setActiveSection} />
      <div className="app-main">
        <TopHeader pageTitle={activeSection} />
        <main className="page-content">
          {activeSection === 'Overview' ? <OverviewPage /> : <PlaceholderPage section={activeSection} />}
        </main>
      </div>
    </div>
  )
}

export default AppShell
