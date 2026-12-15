import unittest

from tests.base import BaseAPITestCase


class WorkspaceCRUDTests(BaseAPITestCase):
    def test_workspace_crud_lifecycle(self) -> None:
        # First workspace auto-activates
        create_res = self.client.post(
            "/api/workspaces/",
            json={"name": "  Finance Docs  ", "icon": "📊"},
        )
        self.assertEqual(create_res.status_code, 201)
        body = create_res.json()
        self.assertEqual(body["status"], "ok")
        workspace = body["data"]
        self.assertEqual(workspace["name"], "Finance Docs")
        self.assertEqual(workspace["icon"], "📊")
        self.assertTrue(workspace["is_active"])
        workspace_id = workspace["id"]

        # Duplicate name -> 409
        dup_res = self.client.post(
            "/api/workspaces/",
            json={"name": "finance docs"},
        )
        self.assertEqual(dup_res.status_code, 409)
        self.assertEqual(dup_res.json()["status"], "error")

        # Blank name -> 422
        invalid_res = self.client.post(
            "/api/workspaces/",
            json={"name": "   "},
        )
        self.assertEqual(invalid_res.status_code, 422)
        self.assertEqual(invalid_res.json()["status"], "error")

        # List with search & pagination
        list_res = self.client.get("/api/workspaces/?search=finance&limit=10")
        self.assertEqual(list_res.status_code, 200)
        list_data = list_res.json()["data"]
        self.assertEqual(list_data["total"], 1)
        self.assertEqual(len(list_data["items"]), 1)

        # Get by ID
        get_res = self.client.get(f"/api/workspaces/{workspace_id}")
        self.assertEqual(get_res.status_code, 200)
        self.assertEqual(get_res.json()["data"]["id"], workspace_id)

        # Cannot deactivate the active workspace directly -> 400
        deactivate_res = self.client.patch(
            f"/api/workspaces/{workspace_id}",
            json={"is_active": False},
        )
        self.assertEqual(deactivate_res.status_code, 400)
        self.assertEqual(deactivate_res.json()["status"], "error")

        # Partial Update (PATCH icon)
        patch_res = self.client.patch(
            f"/api/workspaces/{workspace_id}",
            json={"icon": "📁"},
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.json()["data"]["icon"], "📁")

        # Delete
        del_res = self.client.delete(f"/api/workspaces/{workspace_id}")
        self.assertEqual(del_res.status_code, 200)

        # Verify deleted -> 404
        missing_res = self.client.get(f"/api/workspaces/{workspace_id}")
        self.assertEqual(missing_res.status_code, 404)
        self.assertEqual(missing_res.json()["status"], "error")

    def test_single_active_workspace_switcher(self) -> None:
        # Create ws1 (auto-active) and ws2 (inactive by default)
        ws1 = self.client.post("/api/workspaces/", json={"name": "Workspace A"}).json()["data"]
        ws2 = self.client.post("/api/workspaces/", json={"name": "Workspace B"}).json()["data"]
        self.assertTrue(ws1["is_active"])
        self.assertFalse(ws2["is_active"])

        # Active endpoint returns ws1
        active_res = self.client.get("/api/workspaces/active")
        self.assertEqual(active_res.status_code, 200)
        self.assertEqual(active_res.json()["data"]["id"], ws1["id"])

        # Switch to ws2 via /activate
        act_res = self.client.post(f"/api/workspaces/{ws2['id']}/activate")
        self.assertEqual(act_res.status_code, 200)
        self.assertTrue(act_res.json()["data"]["is_active"])

        # Verify ws1 is now inactive and ws2 is active
        ws1_after = self.client.get(f"/api/workspaces/{ws1['id']}").json()["data"]
        self.assertFalse(ws1_after["is_active"])
        self.assertEqual(
            self.client.get("/api/workspaces/active").json()["data"]["id"], ws2["id"]
        )

        # Switch back to ws1 via PATCH is_active=True
        patch_res = self.client.patch(
            f"/api/workspaces/{ws1['id']}", json={"is_active": True}
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertTrue(patch_res.json()["data"]["is_active"])
        ws2_after = self.client.get(f"/api/workspaces/{ws2['id']}").json()["data"]
        self.assertFalse(ws2_after["is_active"])

        # Deleting active ws1 promotes remaining ws2 to active
        self.client.delete(f"/api/workspaces/{ws1['id']}")
        self.assertEqual(
            self.client.get("/api/workspaces/active").json()["data"]["id"], ws2["id"]
        )


if __name__ == "__main__":
    unittest.main()
