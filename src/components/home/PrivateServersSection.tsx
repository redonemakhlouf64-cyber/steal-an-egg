import { Link } from 'react-router-dom';
import { privateServers } from '../../data/catalog';
import { ServerCard } from '../servers/ServerCard';
import { Icon } from '../ui/Icon';
import { SectionHeading } from '../ui/SectionHeading';

/** Compact home-page preview of the two private server listings from the reference page. */
export function PrivateServersSection() {
  return (
    <section className="section servers-section servers-section--home" aria-labelledby="servers-heading">
      <div className="container">
        <SectionHeading
          id="servers-heading"
          icon="server"
          title="Active Private Servers"
          count={privateServers.length}
          countUnit="servers"
          action={
            <Link to="/servers" className="section-heading__link">
              Server details
              <Icon name="arrowRight" size={15} />
            </Link>
          }
        />
        <div className="servers-grid">
          {privateServers.map((server) => (
            <ServerCard key={server.id} server={server} compact />
          ))}
        </div>
      </div>
    </section>
  );
}
