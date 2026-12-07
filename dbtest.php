<?php

$DB_HOST = 'localhost';
$DB_NAME = 'smartretail_sim';
$DB_USER = 'root';
$DB_PASS = '';

try {

    $pdo = new PDO(
        "mysql:host=$DB_HOST;dbname=$DB_NAME;charset=utf8mb4",
        $DB_USER,
        $DB_PASS
    );

    echo "Database connection successful";

} catch (PDOException $e) {

    echo "Database connection failed: ";
    echo $e->getMessage();

}

?>