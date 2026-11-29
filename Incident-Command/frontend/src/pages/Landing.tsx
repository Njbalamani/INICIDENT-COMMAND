import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiHealth } from '../lib/api';
import { Icon } from '../components/Layout';
import { Badge, Button } from '../components/UI';

const features = [
  { icon: 'incidents', title: 'Incident command', text: 'Triage, assign, escalate and resolve incidents with a single auditable workflow.' },
  { icon: 'command', title: 'Live operations', text: 'Stream incident events across the organization through authenticated WebSocket updates.' },
  { icon: 'response', title: 'Response workflow', text: 'Coordinate priority tasks, checklists and accountable owners during every phase.' },
  { icon: 'continuity', title: 'Business continuity', text: 'Maintain critical functions, impact analyses and versioned continuity plans.' },
  { icon: 'recovery', title: 'Disaster recovery', text: 'Track recovery plans, tasks and exercises without triggering real infrastructure changes.' },
  { icon: 'analytics', title: 'Decision analytics', text: 'Measure volume, response time, departmental load and recovery readiness from live data.' }
];

export function Landing() {
  const [healthy, setHealthy] = useState(false);

  useEffect(() => {
    let active = true;
    void apiHealth().then((result) => { if (active) setHealthy(result); });
    return () => { active = false; };
  }, []);

  return (
    <div className="landing">
      <header className="landing-header">
        <div className="landing-container landing-nav">
          <Link className="landing-brand" to="/">
            <span className="landing-mark">S</span>
            <span><strong>SENTINEL</strong><small>Incident Command</small></span>
          </Link>
          <nav>
            <a href="#platform">Platform</a>
            <a href="#operations">Operations</a>
            <a href="#integrations">Integrations</a>
          </nav>
          <div className="landing-actions">
            <Link className="button button-secondary button-sm" to="/login">Sign in</Link>
            <Link className="button button-primary button-sm" to="/register">Start workspace</Link>
          </div>
        </div>
      </header>

      <section className="landing-container hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> Enterprise resilience, coordinated</div>
          <h1>Command every incident with absolute clarity.</h1>
          <p>
            Sentinel unifies incident response, business continuity and disaster recovery in one
            premium command center built for high-stakes operations.
          </p>
          <div className="hero-actions">
            <Link className="button button-primary button-lg" to="/register">Create your workspace</Link>
            <Link className="button button-secondary button-lg" to="/login">Enter command center</Link>
          </div>
          <div className="hero-status">
            <Badge tone={healthy ? 'green' : 'amber'}>{healthy ? 'API online' : 'API not connected'}</Badge>
            <span>JWT protected · organization scoped · role aware</span>
          </div>
        </div>
        <div className="hero-visual">
          <div className="visual-glow" />
          <div className="visual-panel">
            <div className="visual-panel-head">
              <span className="visual-dots"><i /><i /><i /></span>
              <span>Incident timeline</span>
              <Badge tone="purple">Live</Badge>
            </div>
            <div className="visual-flow">
              {['Detect', 'Triage', 'Coordinate', 'Recover'].map((step, index) => (
                <div className="visual-step" key={step}>
                  <span className="visual-step-index">0{index + 1}</span>
                  <strong>{step}</strong>
                  <div className="visual-step-line" />
                </div>
              ))}
            </div>
            <div className="visual-event">
              <span className="visual-event-icon"><Icon name="command" size={16} /></span>
              <div><strong>Unified event stream</strong><p>Incidents, assignments and escalations stay in sync.</p></div>
            </div>
            <div className="visual-event">
              <span className="visual-event-icon blue"><Icon name="analytics" size={16} /></span>
              <div><strong>Operational intelligence</strong><p>Live metrics turn response data into decisions.</p></div>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-container landing-section" id="platform">
        <div className="landing-section-head">
          <span className="section-kicker">The platform</span>
          <h2>One operating picture from alert to after-action.</h2>
          <p>Every module is backed by your organization's live API data — no placeholder metrics, no disconnected screens.</p>
        </div>
        <div className="feature-grid">
          {features.map((feature) => (
            <article className="feature-card" key={feature.title}>
              <span className="feature-icon"><Icon name={feature.icon} size={22} /></span>
              <h3>{feature.title}</h3>
              <p>{feature.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-container landing-band" id="operations">
        <div>
          <span className="section-kicker">Built for continuity</span>
          <h2>From the first signal to the final lesson.</h2>
          <p>Detect and command incidents, execute response plans, maintain continuity, rehearse recovery and capture improvements in one secure workspace.</p>
        </div>
        <div className="band-steps">
          {[
            ['01', 'Detect & acknowledge', 'Capture the incident and establish command.'],
            ['02', 'Mobilize response', 'Assign owners, tasks and checklists.'],
            ['03', 'Sustain continuity', 'Protect critical functions with known RTO/RPO.'],
            ['04', 'Review & improve', 'Turn root causes into tracked actions.']
          ].map(([number, title, text]) => (
            <div className="band-step" key={number}>
              <span>{number}</span>
              <div><strong>{title}</strong><p>{text}</p></div>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-container landing-cta" id="integrations">
        <div className="cta-orb" />
        <div>
          <h2>Your command center is ready.</h2>
          <p>Connect to your Django REST API, authenticate with your organization slug and start operating with real-time visibility.</p>
          <div className="hero-actions">
            <Link className="button button-primary button-lg" to="/register">Register organization</Link>
            <Link className="button button-secondary button-lg" to="/login">Sign in</Link>
          </div>
        </div>
      </section>

      <footer className="landing-footer landing-container">
        <span>© {new Date().getFullYear()} Sentinel · Incident Command</span>
        <span>API driven · WebSocket live updates · Organization scoped</span>
      </footer>
    </div>
  );
}
