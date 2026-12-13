import React from 'react';
import { Outlet } from 'react-router-dom';
import GlobalNavigation from './navigation/GlobalNavigation';
import OfflineStatusBanner from './OfflineStatusBanner';

const Layout: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#F4F7FA] dark:bg-background text-[#1E293B] dark:text-foreground flex flex-col font-sans transition-colors duration-200">
      <OfflineStatusBanner />
      <GlobalNavigation>
        <main className="p-3 sm:p-5 lg:p-7 min-w-0 max-w-full overflow-x-hidden">
          <Outlet />
        </main>
      </GlobalNavigation>
    </div>
  );
};

export default Layout;
