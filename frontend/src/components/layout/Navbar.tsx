import { LogOut, Bell } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/store/authStore";

export default function Navbar() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <header className="sticky top-0 z-50 flex h-14 items-center gap-4 border-b bg-background px-6">
      <span className="font-bold text-lg tracking-tight">meetz</span>
      <div className="ml-auto flex items-center gap-3">
        <Bell className="h-4 w-4 text-muted-foreground" />
        {user && (
          <span className="text-sm text-muted-foreground hidden sm:block">{user.name}</span>
        )}
        <Button variant="ghost" size="icon" onClick={handleLogout} title="Log out">
          <LogOut className="h-4 w-4" />
        </Button>
      </div>
    </header>
  );
}
