package com.puffy.servlet;

import com.puffy.dao.CheckinDAO;
import com.puffy.util.CorsFilter;
import com.puffy.util.JsonUtil;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;
import java.time.LocalDate;
import java.util.Map;

@WebServlet("/api/checkins/*")
public class CheckinServlet extends HttpServlet {

    private final CheckinDAO dao = new CheckinDAO();

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        try {
            long userId = CorsFilter.resolveUserId(req);
            String path = req.getPathInfo();
            if (path == null || "/".equals(path)) {
                String from = req.getParameter("from");
                String to = req.getParameter("to");
                if (from == null || to == null) {
                    to = LocalDate.now().toString();
                    from = LocalDate.now().minusDays(6).toString();
                }
                JsonUtil.sendJson(resp, 200, dao.findBetween(userId, from, to));
                return;
            }
            String date = path.substring(1);
            Map<String, Object> checkin = dao.getByDate(userId, date);
            if (checkin == null) {
                JsonUtil.sendJson(resp, 200, Map.of("date", date, "mood", 0, "note", ""));
                return;
            }
            JsonUtil.sendJson(resp, 200, checkin);
        } catch (Exception e) {
            JsonUtil.sendError(resp, 500, e.getMessage());
        }
    }

    @Override
    protected void doPut(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        try {
            long userId = CorsFilter.resolveUserId(req);
            String path = req.getPathInfo();
            String date = (path != null && path.length() > 1) ? path.substring(1) : LocalDate.now().toString();
            Map<String, Object> body = JsonUtil.readJsonObject(req);
            int mood = JsonUtil.numInt(body, "mood", 3);
            String note = JsonUtil.str(body, "note", "");
            JsonUtil.sendJson(resp, 200, dao.upsert(userId, date, mood, note));
        } catch (Exception e) {
            JsonUtil.sendError(resp, 500, e.getMessage());
        }
    }
}
