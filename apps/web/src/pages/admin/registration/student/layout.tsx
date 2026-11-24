import { Outlet, useOutletContext } from "react-router-dom";

/**
 * Student registration section. The admin shell owns the mobile nav sheet, so
 * this forwards its `openMobileNav` context instead of mounting a second drawer.
 */
const AdminLayout = () => {
    const context = useOutletContext<{ openMobileNav: () => void }>();
    return <Outlet context={context} />;
};

export default AdminLayout;
