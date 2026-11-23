import { Outlet, useOutletContext } from "react-router-dom";

/** Pass-through: account navigation lives in the shell's top-bar menu. */
const ProfileLayout = () => {
  const context = useOutletContext();
  return <Outlet context={context} />;
};

export default ProfileLayout;
