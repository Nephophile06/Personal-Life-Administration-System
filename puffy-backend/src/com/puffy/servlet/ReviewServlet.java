package com.puffy.servlet;

import com.puffy.dao.CheckinDAO;
import com.puffy.dao.GoalDAO;
import com.puffy.util.CorsFilter;
import com.puffy.util.DBConnection;
import com.puffy.util.JsonUtil;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;
import java.sql.CallableStatement;
import java.sql.Connection;
import java.sql.Types;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;

@WebServlet("/api/review/week")
public class ReviewServlet extends HttpServlet {

    private final GoalDAO goalDao = new GoalDAO();
    private final CheckinDAO checkinDao = new CheckinDAO();

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        try {
            long userId = CorsFilter.resolveUserId(req);
            String dateStr = req.getParameter("date");
            LocalDate end = (dateStr == null || dateStr.isBlank()) ? LocalDate.now() : LocalDate.parse(dateStr.substring(0, 10));
            LocalDate start = end.minusDays(6);

            int tasksDone = 0;
            double totalSpent = 0.0;
            int habitLogs = 0;

            try (Connection conn = DBConnection.getConnection();
                 CallableStatement cs = conn.prepareCall("{call sp_generate_weekly_summary(?, ?, ?, ?)}")) {
                cs.setLong(1, userId);
                cs.registerOutParameter(2, Types.NUMERIC);
                cs.registerOutParameter(3, Types.NUMERIC);
                cs.registerOutParameter(4, Types.NUMERIC);
                cs.execute();
                tasksDone = cs.getInt(2);
                totalSpent = Math.round(cs.getDouble(3) * 100.0) / 100.0;
                habitLogs = cs.getInt(4);
            }

            Map<String, Object> out = new LinkedHashMap<>();
            out.put("from", start.toString());
            out.put("to", end.toString());
            out.put("tasksDone", tasksDone);
            out.put("totalSpent", totalSpent);
            out.put("habitLogs", habitLogs);
            out.put("goals", goalDao.findAll(userId));
            out.put("checkins", checkinDao.findBetween(userId, start.toString(), end.toString()));
            JsonUtil.sendJson(resp, 200, out);
        } catch (Exception e) {
            JsonUtil.sendError(resp, 500, e.getMessage());
        }
    }
}
