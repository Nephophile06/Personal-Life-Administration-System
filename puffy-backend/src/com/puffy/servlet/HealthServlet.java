package com.puffy.servlet;

import com.puffy.util.DBConnection;
import com.puffy.util.JsonUtil;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.util.LinkedHashMap;
import java.util.Map;

@WebServlet("/api/health")
public class HealthServlet extends HttpServlet {

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("service", "puffy-java-api");
        try (Connection conn = DBConnection.getConnection();
             PreparedStatement ps = conn.prepareStatement("SELECT USER FROM dual");
             ResultSet rs = ps.executeQuery()) {
            out.put("status", "ok");
            out.put("database", rs.next() ? rs.getString(1) : DBConnection.getUser());
            JsonUtil.sendJson(resp, 200, out);
        } catch (Exception e) {
            out.put("status", "error");
            out.put("error", e.getMessage());
            JsonUtil.sendJson(resp, 500, out);
        }
    }
}
