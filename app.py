from flask import Flask, render_template, request, jsonify
import sqlite3
from pathlib import Path

app = Flask(__name__)

# Ubicación de la base de datos
RUTA_DB = Path(__file__).resolve().parent / "activate.db"


# Conectar con SQLite
def conectar_db():
    conexion = sqlite3.connect(RUTA_DB)
    conexion.row_factory = sqlite3.Row
    return conexion


# Crear la tabla de deportes
def crear_tabla():
    conexion = conectar_db()

    conexion.execute("""
        CREATE TABLE IF NOT EXISTS deportes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT NOT NULL,
            titulo TEXT NOT NULL,
            duracion INTEGER NOT NULL
        )
    """)

    conexion.commit()
    conexion.close()


# Crear la tabla automáticamente
crear_tabla()


# Página principal
@app.route("/")
def inicio():
    return render_template("index.html")


# Guardar un deporte
@app.route("/guardar_deporte", methods=["POST"])
def guardar_deporte():
    datos = request.get_json()

    if not datos:
        return jsonify({"error": "No se recibieron datos"}), 400

    email = datos.get("email", "").strip().lower()
    titulo = datos.get("titulo", "").strip()
    duracion = datos.get("duracion")

    if not email or not titulo:
        return jsonify({"error": "Faltan datos"}), 400

    try:
        duracion = int(duracion)
        if duracion <= 0:
            raise ValueError
    except (ValueError, TypeError):
        return jsonify({"error": "Duración inválida"}), 400

    conexion = conectar_db()

    cursor = conexion.execute("""
        INSERT INTO deportes (email, titulo, duracion)
        VALUES (?, ?, ?)
    """, (email, titulo, duracion))

    conexion.commit()
    nuevo_id = cursor.lastrowid
    conexion.close()

    return jsonify({
        "mensaje": "Deporte guardado correctamente",
        "id": nuevo_id
    })


# Mostrar los deportes guardados
@app.route("/obtener_deportes", methods=["GET"])
def obtener_deportes():
    email = request.args.get("email", "").strip().lower()

    if not email:
        return jsonify({"error": "Falta el correo"}), 400

    conexion = conectar_db()

    deportes = conexion.execute("""
        SELECT id, titulo, duracion
        FROM deportes
        WHERE email = ?
        ORDER BY id DESC
    """, (email,)).fetchall()

    conexion.close()

    return jsonify([dict(deporte) for deporte in deportes])


# Eliminar un deporte
@app.route("/eliminar_deporte/<int:id>", methods=["DELETE"])
def eliminar_deporte(id):
    datos = request.get_json() or {}
    email = datos.get("email", "").strip().lower()

    if not email:
        return jsonify({"error": "Falta el correo"}), 400

    conexion = conectar_db()

    cursor = conexion.execute("""
        DELETE FROM deportes
        WHERE id = ? AND email = ?
    """, (id, email))

    conexion.commit()
    eliminado = cursor.rowcount
    conexion.close()

    if eliminado == 0:
        return jsonify({"error": "No se encontró el deporte"}), 404

    return jsonify({"mensaje": "Deporte eliminado correctamente"})


# Iniciar Flask
if __name__ == "__main__":
    app.run(debug=True)