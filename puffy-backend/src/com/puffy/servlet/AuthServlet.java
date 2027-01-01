package com.puffy.servlet;

import com.puffy.dao.UserDAO;
import com.puffy.util.CorsFilter;
import com.puffy.util.JsonUtil;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;

@WebServlet(urlPatterns = {
        "/api/auth/login",
        "/api/auth/register",
        "/api/auth/logout",
        "/api/profile",
        "/api/onboarding"
})
public class AuthServlet extends HttpServlet {

    private final UserDAO dao = new UserDAO();

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        try {
            if ("/api/profile".equals(req.getServletPath())) {
                long userId = CorsFilter.resolveUserId(req);
                Map<String, Object> profile = dao.getProfile(userId);
                if (profile == null) {
                    JsonUtil.sendError(resp, 404, "Profile not found");
                    return;
                }
                JsonUtil.sendJson(resp, 200, profile);
                return;
            }
            JsonUtil.sendError(resp, 405, "Method not allowed");
        } catch (Exception e) {
            JsonUtil.sendError(resp, 500, e.getMessage());
        }
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        String path = req.getServletPath();
        try {
            if ("/api/auth/logout".equals(path)) {
                HttpSession session = req.getSession(false);
                if (session != null) session.invalidate();
                JsonUtil.sendJson(resp, 200, Map.of("ok", true));
                return;
            }

            Map<String, Object> body = JsonUtil.readJsonObject(req);

            if ("/api/auth/login".equals(path)) {
                String identifier = JsonUtil.str(body, "identifier",
                        JsonUtil.str(body, "email", JsonUtil.str(body, "username", "")));
                String password = JsonUtil.str(body, "password", "");
                Map<String, Object> profile = dao.authenticate(identifier, password);
                if (profile == null) {
                    JsonUtil.sendError(resp, 401, "Invalid credentials or inactive account");
                    return;
                }
                HttpSession session = req.getSession(true);
                session.setAttribute("userId", profile.get("userId"));
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("profile", profile);
                JsonUtil.sendJson(resp, 200, out);
                return;
            }

            if ("/api/auth/register".equals(path)) {
                String fullName = JsonUtil.str(body, "name", JsonUtil.str(body, "fullName", ""));
                String username = JsonUtil.str(body, "username", "");
                String email = JsonUtil.str(body, "email", "");
                String password = JsonUtil.str(body, "password", "");
                if (username.isBlank() || email.isBlank() || password.length() < 4) {
                    JsonUtil.sendError(resp, 400, "Username, email, and password (min 4 chars) are required");
                    return;
                }
                Map<String, Object> profile = dao.register(fullName, username, email, password);
                if (profile == null) {
                    JsonUtil.sendError(resp, 409, "Username or email already exists");
                    return;
                }
                HttpSession session = req.getSession(true);
                session.setAttribute("userId", profile.get("userId"));
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("profile", profile);
                JsonUtil.sendJson(resp, 201, out);
                return;
            }

            if ("/api/onboarding".equals(path)) {
                long userId = CorsFilter.resolveUserId(req);
                Map<String, Object> profile = dao.saveProfile(userId, body);
                JsonUtil.sendJson(resp, 200, profile);
                return;
            }

            JsonUtil.sendError(resp, 404, "Unknown auth route");
        } catch (IllegalArgumentException e) {
            JsonUtil.sendError(resp, 400, e.getMessage());
        } catch (Exception e) {
            JsonUtil.sendError(resp, 500, e.getMessage());
        }
    }

    @Override
    protected void doPut(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        try {
            if ("/api/profile".equals(req.getServletPath())) {
                long userId = CorsFilter.resolveUserId(req);
                Map<String, Object> body = JsonUtil.readJsonObject(req);
                Map<String, Object> profile = dao.saveProfile(userId, body);
                if (profile == null) {
                    JsonUtil.sendError(resp, 404, "Profile not found");
                    return;
                }
                JsonUtil.sendJson(resp, 200, profile);
                return;
            }
            JsonUtil.sendError(resp, 405, "Method not allowed");
        } catch (Exception e) {
            JsonUtil.sendError(resp, 500, e.getMessage());
        }
    }
}
