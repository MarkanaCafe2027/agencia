"use client";

// HU-32 · Paso 6.2 a 6.5: la sala de la Agencia de Marketing. El Director al centro y los 9
// especialistas en un círculo de radio 4. Cada agente es una cápsula y una esfera en su escritorio,
// con su nombre y su modelo encima (etiqueta HTML con las letras del panel, D64).
// Pensando: verde Markana con pulso y línea animada desde el Director. Generando un medio (J2):
// el mismo pulso y, en su etiqueta, «Generando imagen», «Generando video», etc. Sin nadie pensando, la escena
// solo dibuja cuando algo cambia (frameloop "demand"). Si baja de 20 cuadros por segundo, quita sombras.

import { COLOR } from "@agencia/estilo";
import { Html, Line, OrbitControls, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type * as THREE from "three";
import type { AgenteVista } from "@/lib/agencia";
import { COLOR_ESTADO, NOMBRE_ESTADO, posiciones, type EstadoDeAgente } from "@/lib/vista-agencia";

interface Props {
  agentes: AgenteVista[];
  estados: Map<string, EstadoDeAgente>;
  seleccionado: string | null;
  onElegir: (clave: string) => void;
  /** true mientras alguien piensa o corre una repetición: la escena se anima. */
  animada: boolean;
}

function Agente({
  agente,
  estado,
  posicion,
  elegido,
  conSombras,
  onElegir,
  etiquetas,
}: {
  etiquetas: RefObject<HTMLDivElement | null>;
  agente: AgenteVista;
  estado: EstadoDeAgente;
  posicion: [number, number, number];
  elegido: boolean;
  conSombras: boolean;
  onElegir: () => void;
}) {
  const cuerpo = useRef<THREE.Group>(null);
  const material = useRef<THREE.MeshStandardMaterial>(null);
  const pensando = estado.estado === "pensando" || estado.estado === "generando";
  const color = COLOR_ESTADO[estado.estado];
  // El agente mira al centro de la sala.
  const giro = Math.atan2(-posicion[0], -posicion[2]);

  useFrame(({ clock }) => {
    if (!material.current || !cuerpo.current) return;
    if (pensando) {
      const t = clock.getElapsedTime();
      material.current.emissiveIntensity = 0.35 + 0.35 * Math.sin(t * 5);
      cuerpo.current.position.y = Math.abs(Math.sin(t * 8)) * 0.06; // escribe
    } else {
      material.current.emissiveIntensity = estado.estado === "espera" ? 0 : 0.15;
      cuerpo.current.position.y = 0;
    }
  });

  return (
    <group
      position={posicion}
      rotation={[0, giro, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onElegir();
      }}
      onPointerOver={() => (document.body.style.cursor = "pointer")}
      onPointerOut={() => (document.body.style.cursor = "")}
    >
      {/* Escritorio */}
      <mesh position={[0, 0.45, 0.55]} castShadow={conSombras} receiveShadow={conSombras}>
        <boxGeometry args={[1.3, 0.08, 0.6]} />
        <meshStandardMaterial color={COLOR.blanco} />
      </mesh>
      <mesh position={[0, 0.22, 0.55]}>
        <boxGeometry args={[1.1, 0.44, 0.5]} />
        <meshStandardMaterial color={COLOR.mentaClaro} />
      </mesh>
      {/* Personaje */}
      <group ref={cuerpo}>
        <mesh position={[0, 0.6, 0]} castShadow={conSombras}>
          <capsuleGeometry args={[0.24, 0.5, 6, 16]} />
          <meshStandardMaterial ref={material} color={color} emissive={color} emissiveIntensity={0} />
        </mesh>
        <mesh position={[0, 1.2, 0]} castShadow={conSombras}>
          <sphereGeometry args={[0.2, 24, 16]} />
          <meshStandardMaterial color={color} />
        </mesh>
      </group>
      {elegido && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0.2]}>
          <ringGeometry args={[0.75, 0.85, 40]} />
          <meshBasicMaterial color={COLOR.negro} />
        </mesh>
      )}
      <Html position={[0, 1.75, 0]} center zIndexRange={[10, 0]} portal={etiquetas as RefObject<HTMLElement>}>
        <button
          type="button"
          onClick={onElegir}
          data-testid={`etiqueta-${agente.clave}`}
          data-estado={estado.estado}
          className={`pointer-events-auto whitespace-nowrap rounded-lg border bg-white/90 px-2 py-0.5 text-center leading-tight shadow-sm ${
            elegido ? "border-negro" : "border-negro/20"
          }`}
        >
          <span className="block text-[11px] font-semibold md:text-xs">{agente.nombre}</span>
          {/* En el celular, solo el nombre: el modelo está en el panel de detalle. */}
          <span className="hidden text-[10px] text-gris md:block">{agente.modelo}</span>
          {estado.etiqueta ? (
            <span className="block text-[10px] font-semibold md:text-[11px]" data-testid={`generando-${agente.clave}`}>
              {estado.etiqueta}
            </span>
          ) : (
            <span className="sr-only">{NOMBRE_ESTADO[estado.estado]}</span>
          )}
        </button>
      </Html>
    </group>
  );
}

/** Línea punteada que avanza del Director al especialista que está pensando. */
function Encargo({ hasta }: { hasta: [number, number, number] }) {
  const linea = useRef<{ material: { dashOffset: number } }>(null);
  useFrame((_, delta) => {
    if (linea.current) linea.current.material.dashOffset -= delta * 1.5;
  });
  return (
    <Line
      ref={linea as never}
      points={[
        [0, 1, 0],
        [hasta[0], 1, hasta[2]],
      ]}
      color={COLOR.verdeMarkana}
      lineWidth={2.5}
      dashed
      dashSize={0.3}
      gapSize={0.2}
    />
  );
}

/** En pantallas angostas (celular de pie) la cámara se aleja para que quepa toda la sala. */
function Encuadre() {
  const { camera, size, invalidate } = useThree();
  const aspecto = size.width / Math.max(1, size.height);
  useEffect(() => {
    const lejos = aspecto < 1.2 ? Math.min(1.9, 1.25 / aspecto) : 1;
    camera.position.set(0, 7.5 * lejos, 9.5 * lejos);
    camera.lookAt(0, 0.6, 0);
    invalidate();
  }, [aspecto, camera, invalidate]);
  return null;
}

export default function AgenciaMarketing({ agentes, estados, seleccionado, onElegir, animada }: Props) {
  const [conSombras, setConSombras] = useState(true);
  const lugares = useMemo(() => posiciones(agentes), [agentes]);
  const director = agentes.find((a) => a.rol === "orquestador")?.clave;
  // Contenedor fijo de las etiquetas: sin él, Drei monta la primera antes de que el lienzo se
  // conecte, la cambia de lugar y queda vacía (la del Director no se veía).
  const etiquetas = useRef<HTMLDivElement>(null);

  return (
    <div ref={etiquetas} className="relative h-full w-full">
      <Canvas
        dpr={[1, 1.5]}
        frameloop={animada ? "always" : "demand"}
        shadows={conSombras}
        camera={{ position: [0, 7.5, 9.5], fov: 45 }}
        flat
        gl={{ antialias: true }}
        data-testid="escena"
        data-sombras={conSombras}
        aria-label="Sala de la Agencia de Marketing en 3D"
        role="img"
      >
        {animada && (
          <PerformanceMonitor ms={500} iterations={10} threshold={0.8} bounds={() => [20, 1000]} onDecline={() => setConSombras(false)} />
        )}
        <Encuadre />
        <color attach="background" args={[COLOR.blanco]} />
        <ambientLight intensity={1.4} />
        <directionalLight
          position={[5, 10, 6]}
          intensity={1.8}
          castShadow={conSombras}
          shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-7}
          shadow-camera-right={7}
          shadow-camera-top={7}
          shadow-camera-bottom={-7}
        />
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow={conSombras}>
          <circleGeometry args={[6.5, 64]} />
          <meshStandardMaterial color={COLOR.mentaClaro} />
        </mesh>
        {agentes.map((a) => (
          <Agente
            key={a.clave}
            agente={a}
            estado={estados.get(a.clave) ?? { estado: "espera", pasoId: null }}
            posicion={lugares.get(a.clave) ?? [0, 0, 0]}
            elegido={seleccionado === a.clave}
            conSombras={conSombras}
            onElegir={() => onElegir(a.clave)}
            etiquetas={etiquetas}
          />
        ))}
        {agentes
          .filter((a) => a.clave !== director && estados.get(a.clave)?.estado === "pensando")
          .map((a) => (
            <Encargo key={a.clave} hasta={lugares.get(a.clave)!} />
          ))}
        <OrbitControls
          makeDefault
          enablePan={false}
          minDistance={7}
          maxDistance={22}
          minPolarAngle={0.3}
          maxPolarAngle={1.3}
          target={[0, 0.6, 0]}
        />
      </Canvas>
    </div>
  );
}
