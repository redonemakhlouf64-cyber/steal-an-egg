import { Link } from 'react-router-dom';
import { ServerCard } from '../components/servers/ServerCard';
import { Icon } from '../components/ui/Icon';
import { PageHero } from '../components/ui/PageHero';
import { privateServers } from '../data/catalog';

export function ServersPage() {
  return (
    <>
      <PageHero
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Private Servers' }]}
        eyebrow="Private servers"
        eyebrowIcon="server"
        title="Active Private Servers"
        description="Private server listings from the Steal An Egg catalog, including slot status, capacity and server IDs."
      />

      <section className="section servers-page" aria-label="Server listings">
        <div className="container">
          <div className="servers-grid servers-grid--page">
            {privateServers.map((server) => (
              <ServerCard key={server.id} server={server} />
            ))}
          </div>

          <div className="notice">
            <span className="notice__icon" aria-hidden="true">
              <Icon name="info" size={19} />
            </span>
            <p>
              Joining a server and reward delivery are not available in this build. <strong>Join</strong> opens the
              claim popup (username step, then a reserved verification stage), while <strong>Copy ID</strong> copies
              the server ID to your clipboard.
            </p>
          </div>

          <div className="servers-cta">
            <Link to="/rewards" className="btn btn--primary">
              Browse all rewards
              <Icon name="arrowRight" size={17} />
            </Link>
            <Link to="/" className="btn btn--ghost">
              <Icon name="home" size={17} />
              Back to home
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
