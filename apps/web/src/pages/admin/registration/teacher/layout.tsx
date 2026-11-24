import { Outlet, useOutletContext } from "react-router-dom";

/**
 * Teacher registration section. The admin shell owns the mobile nav sheet, so
 * this forwards its `openMobileNav` context instead of mounting a second drawer.
 */
const Teacherlayout = () => {
    const context = useOutletContext<{ openMobileNav: () => void }>();
    return (
        <div className="flex-1 overflow-hidden">
            <Outlet context={context} />
        </div>
    );
};

export default Teacherlayout;
