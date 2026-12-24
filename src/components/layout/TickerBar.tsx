import { SITE } from '../../data/site';
import { Icon } from '../ui/Icon';

/** Slim status strip kept from the reference page. Values are static reference copy. */
export function TickerBar() {
  return (
    <div className="ticker">
      <div className="container ticker__inner">
        <p className="ticker__left">
          <span className="pulse-dot" aria-hidden="true" />
          <span>
            Server Status: <strong>{SITE.serverStatus}</strong>
          </span>
        </p>
        <p className="ticker__right">
          <Icon name="users" size={14} />
          <span>
            <strong>{SITE.onlineCount}</strong> Online
          </span>
        </p>
      </div>
    </div>
  );
}
