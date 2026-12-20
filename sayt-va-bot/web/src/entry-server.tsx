import { renderToString } from 'react-dom/server'
import { HowItWorksView } from './components/HowItWorksView'

export function renderLandingHtml(): string {
  return renderToString(
    <HowItWorksView
      isRu={false}
      showHeader={true}
      onRegister={() => undefined}
      onLogin={() => undefined}
      onHome={() => undefined}
    />,
  )
}

export function renderHowItWorksHtml(): string {
  return renderToString(
    <HowItWorksView
      isRu={false}
      showHeader={true}
      onRegister={() => undefined}
      onLogin={() => undefined}
      onHome={() => undefined}
    />,
  )
}
