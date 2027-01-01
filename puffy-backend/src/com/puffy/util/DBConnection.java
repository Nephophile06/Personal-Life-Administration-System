package com.puffy.util;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;

/**
 * JDBC connection factory for the Puffy Oracle 21c XE schema (c##puffy_admin).
 */
public final class DBConnection {

    private static final String DEFAULT_URL = "jdbc:oracle:thin:@localhost:1521/XE";
    private static final String DEFAULT_USER = "c##puffy_admin";
    private static final String DEFAULT_PASS = "puffy";

    static {
        try {
            Class.forName("oracle.jdbc.OracleDriver");
        } catch (ClassNotFoundException e) {
            throw new ExceptionInInitializerError("Oracle JDBC driver (ojdbc) not found on classpath: " + e.getMessage());
        }
    }

    private DBConnection() {
    }

    public static String getUrl() {
        String env = System.getenv("PUFFY_DB_URL");
        return (env != null && !env.isBlank()) ? env.trim() : DEFAULT_URL;
    }

    public static String getUser() {
        String env = System.getenv("PUFFY_DB_USER");
        return (env != null && !env.isBlank()) ? env.trim() : DEFAULT_USER;
    }

    public static String getPassword() {
        String env = System.getenv("PUFFY_DB_PASS");
        return (env != null && !env.isBlank()) ? env : DEFAULT_PASS;
    }

    public static Connection getConnection() throws SQLException {
        return DriverManager.getConnection(getUrl(), getUser(), getPassword());
    }
}
