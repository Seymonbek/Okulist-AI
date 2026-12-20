"""Read-only production smoke check for the staff dashboard."""

import httpx
import sys

sys.path.insert(0, "/opt/okulist/api")

from app.config import get_settings


def main() -> None:
    cfg = get_settings()
    with httpx.Client(base_url="http://127.0.0.1:8001", timeout=15.0) as client:
        health = client.get("/api/health")
        health.raise_for_status()
        auth = client.post(
            "/api/auth/password-login",
            json={"identifier": cfg.staff_login_username, "password": cfg.staff_login_password},
        )
        auth.raise_for_status()
        result = auth.json()
        assert result["user"]["role"] == "platform_admin"
        headers = {"Authorization": f"Bearer {result['access_token']}"}
        overview = client.get("/api/admin/overview?days=30", headers=headers)
        overview.raise_for_status()
        data = overview.json()
        assert len(data["daily"]) == 30
        assert data["period_sessions"] == sum(day["screenings"] for day in data["daily"])
        assert sum(data["gender"].values()) == data["total_profiles"]
        denied = client.get("/api/admin/overview")
        assert denied.status_code == 401
        print(
            "OK: admin login, overview, unauthenticated denial; "
            f"users={data['total_users']}, profiles={data['total_profiles']}, "
            f"screenings_30d={data['period_sessions']}, "
            f"gender={data['gender']}"
        )


if __name__ == "__main__":
    main()
