import { Outlet, useOutletContext } from "react-router-dom";

/**
 * Recorded-class section. The teacher shell already owns the mobile nav, so
 * this just forwards its `openMobileNav` context to the nested pages instead
 * of mounting a second drawer.
 */
const RecordedLayout = () => {
  const context = useOutletContext<{ openMobileNav: () => void }>();
  return <Outlet context={context} />;
};

export default RecordedLayout;
