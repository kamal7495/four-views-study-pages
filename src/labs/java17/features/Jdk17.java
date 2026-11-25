import java.util.random.RandomGenerator;
import java.lang.reflect.Field;
public class Jdk17 {
    public static void main(String[] a) throws Exception {
        System.out.println("java.version=" + System.getProperty("java.version"));
        RandomGenerator g = RandomGenerator.of("L64X128MixRandom");
        System.out.println("RandomGenerator (JEP 356) algorithm: " + g.getClass().getSimpleName() + ", nextInt(100) with seedless generator is random; interface also implemented by java.util.Random: " + (new java.util.Random() instanceof RandomGenerator));
        try { Field f = String.class.getDeclaredField("value"); f.setAccessible(true); System.out.println("setAccessible succeeded (unexpected)"); }
        catch (Exception e) { System.out.println("JEP 403 strong encapsulation: " + e.getClass().getSimpleName() + " when making String.value accessible"); }
        Object o = 42; String s = switch (o) { case Integer i && i > 40 -> "big " + i; default -> "other"; };
        System.out.println(s);
    }
}
